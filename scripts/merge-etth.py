from collections import Counter
import json
from pathlib import Path
import re
from openpyxl import load_workbook

project = Path(__file__).resolve().parents[1]
root = project / 'dist' / 'data'
index_path = root / 'index.json'
index = json.loads(index_path.read_text())
book = load_workbook(project / 'excel' / 'Дома ETTH.xlsx', read_only=True, data_only=True)
aliases = {
    'г. армавир, заветный п': 'п. Заветный Армавирский р-н',
    'г. лабинск, п. прохладный': 'п. Прохладный Лабинский р-н',
    'курганинск': 'г. Курганинск',
    'отрадная': 'ст. Отрадная',
    'пгт. мостовской': 'пгт Мостовской, Мостовской р-он',
    'п. прогресс': 'п. Прогресс Новокубанский',
    'п. глубокий': 'п. Глубокий, Новокубанский р-он',
    'п. ботаника': 'п. Ботаника Гулькевичский р-н',
    'п. кубань': 'п. Кубань Гулькевичский р-н',
    'с. соколовское': 'с. Соколовское Гулькевичский р-н',
    'шедок': 'с Шедок Мостовской р-н',
    'новоукраинское с': 'Новоукраинское, Гулькевичского р-на',
    'красносельский пгт': 'пгт. Красносельский',
}
def clean(value):
    return ' '.join(str(value).split()) if value is not None else ''

def key(value):
    return re.sub(r'[^а-я0-9]+',' ',value.lower().replace('ё','е')).strip()

def street_key(value):
    value = key(value)
    return re.sub(r'^(?:ул|улица) ', '', value)

def write(path, value):
    path.write_text(json.dumps(value,ensure_ascii=False,separators=(',',':')))

def numbers(house, suffix):
    if re.fullmatch(r'\d+,\d+', house) or ',' in house:
        houses = [part.strip() for part in house.split(',')]
    elif re.fullmatch(r'\d+/\d+(?: +\d+/\d+)+',house):
        houses = house.split()
    else:
        houses = [house]
    if len(houses) > 1 and suffix:
        if not (len(suffix) == 1 and suffix.isalpha() and any(h.lower().endswith(suffix.lower()) for h in houses)):
            return []
    parts = [part.strip() for part in suffix.split(',')]
    values = []
    for h in houses:
        for part in parts:
            if part and not h.lower().endswith(part.lower()):
                h2 = h + ('/' if part.isdecimal() else '') + part
            elif part.isdecimal():
                h2 = h + '/' + part
            else:
                h2 = h
            values.append(re.sub(r'\s+','',h2))
    return values

ids = {key(name): id for name,id in index['cities']}
records = {}
counts = Counter()
for _,_,city,street,house,suffix,full,tech,kind in book.active.iter_rows(min_row=2,values_only=True):
    city,street,house,suffix,full,tech,kind = map(clean,(city,street,house,suffix,full,tech,kind))
    city = re.sub(r'\.\s*(?=[А-ЯЁ])','. ',city)
    city = aliases.get(city.lower(),city)
    if key(city) not in ids:
        id = max(ids.values()) + 1
        ids[key(city)] = id
        index['cities'].append([city,id])
    id = ids[key(city)]
    if id not in records:
        path = root / f'{id}.json'
        records[id] = json.loads(path.read_text()) if path.exists() else {}
    record = records[id]
    note = {
        'МКД': 'Тип застройки: многоквартирный дом (МКД).',
        'ЧС требуется уточнение как подключаем': 'Тип застройки: частный сектор (ЧС). Способ подключения требует уточнения.',
        'Требуется уточнение': 'Тип застройки требует уточнения.',
    }[kind]
    tariff = [tech,'500','','','',note]
    if tariff not in index['terms']:
        index['terms'].append(tariff)
    tariff_id = index['terms'].index(tariff)
    houses = numbers(house,suffix) if not isinstance(house,float) else []
    if re.fullmatch(r'\d+\.\d+',house):
        houses = house.split('.') if house.replace('.',',') in full else []
    if ',' in street:
        houses = []
    if not houses:
        for item in street.split(','):
            item = item.strip()
            name = next((name for name in record if street_key(name)==street_key(item)),item)
            _, review = record.setdefault(name,[[],[]])
            review.append([full.strip(' ,'),note + ' Установка по плану: 500 ₽. Нужно уточнить номер дома.'])
        counts['review']+=1
        continue
    name = next((name for name in record if street_key(name)==street_key(street)),street)
    entries, _ = record.setdefault(name,[[],[]])
    for number in houses:
        entry = [number.lower(),tariff_id]
        if entry not in entries:
            entries.append(entry)
            counts['added']+=1
        else:
            counts['duplicates']+=1
    counts[kind]+=1
for id, record in records.items():
    write(root / f'{id}.json',record)
index['count'] += counts['added']
index['cities'].sort()
write(index_path,index)
print(dict(counts),index['count'])
