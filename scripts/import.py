from openpyxl import load_workbook
from pathlib import Path
from collections import defaultdict
import json
project = Path(__file__).resolve().parents[1]
root = project / 'docs' / 'data'
book=load_workbook(project / 'excel' / 'Адресный реестр Армавир.xlsx',read_only=True,data_only=True)
cities=defaultdict(lambda:[defaultdict(list),defaultdict(list)])
terms=[]
termids={}
def clean(value):
    return str(value).strip() if value is not None else ''
def save(name,value):
    (root/name).write_text(json.dumps(value,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
count=0
for sc,loc,tech,city,street,house,fee,m3,m6,m12,note in book['Адресный реестр'].iter_rows(min_row=2,values_only=True,max_col=11):
    city,street,house=map(clean,(city,street,house))
    if not city or not street or not house: continue
    tariff=tuple(map(clean,(tech,fee,m3,m6,m12,note)))
    if tariff not in termids:
        termids[tariff]=len(terms)
        terms.append(tariff)
    cities[city][0][street].append([house,termids[tariff]])
    count+=1
for source,sc,loc,city,street,fragment,why in book['Требует проверки'].iter_rows(min_row=2,values_only=True,max_col=7):
    city,street=map(clean,(city,street))
    if city and street:
        cities[city][1][street].append(list(map(clean,(fragment,why))))
index=[]
for i,(city,(streets,review)) in enumerate(sorted(cities.items())):
    save(f'{i}.json',{s:[streets.get(s,[]),review.get(s,[])] for s in sorted(streets.keys()|review.keys())})
    index.append([city,i])
save('index.json',{'cities':index,'count':count,'terms':terms})
print(count,len(index),len(terms))
print([(s,rows[0]) for s,rows in list(cities['г. Армавир'][0].items())[:8]])
