const $ = id => document.getElementById(id);
const city = $('city'), street = $('street'), house = $('house');
const result = $('result'), searchNotice = $('search-notice');
const text = (tag, value) => Object.assign(document.createElement(tag), {textContent:value});
const norm = value => String(value).toLowerCase().replaceAll('ё','е').trim();
const place = value => norm(value).replace(/^(?:г(?:ород)?|ст(?:аница)?|х(?:утор)?|п(?:ос[её]лок)?|с(?:ело)?|аул|ул(?:ица)?|пер(?:еулок)?|пр(?:оспект)?)[.\s]+/u,'').replace(/[^а-яa-z0-9]+/gu,' ').trim();
const houseKey = value => norm(value).replace(/^(?:дом|д)\s*\.?\s*/u,'').replace(/\s*(?:корпус|корп\.?|к\.?|строение|стр\.?)\s*(?=\d)/gu,match => /стр/u.test(match)?'с':'к').replace(/[\s.]+/gu,'').replace(/[abcekmonptxy]/gu,char => ({a:'а',b:'в',c:'с',e:'е',k:'к',m:'м',o:'о',n:'н',p:'р',t:'т',x:'х',y:'у'})[char]);
let index;
const data = new Map();
const json = async path => {
  const response = await fetch(path);
  if (!response.ok) throw Error(response.status);
  return response.json();
};
const findCity = () => index?.cities.find(([name]) => norm(name) === norm(city.value))
  ?? index?.cities.find(([name]) => place(name) === place(city.value));
const loadCity = async entry => {
  if (!entry) return {};
  const id = entry[1];
  if (!data.has(id)) data.set(id,json('./data/'+id+'.json').catch(error => {data.delete(id);throw error}));
  return data.get(id);
};
const findStreet = (record, query) => Object.keys(record).find(name => norm(name) === norm(query))
  ?? Object.keys(record).find(name => place(name) === place(query));
const suggestions = (items, query, normalize) => {
  const key = normalize(query);
  return items.filter(item => normalize(item).includes(key)).sort((a,b) =>
    Number(normalize(b).startsWith(key))-Number(normalize(a).startsWith(key))).slice(0,30);
};
const nextField = new Map([[city,street],[street,house]]);
function combo(input, values) {
  const list = $(input.id+'-list');
  let active = -1;
  let revision = 0;
  function close() {
    revision++;
    list.hidden = true;
    input.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');
  }
  async function refresh() {
    const current = ++revision;
    let items;
    try {items = await values()} catch {close(); notice('Данные не загрузились. Повторите попытку.');return}
    if (current !== revision || document.activeElement !== input) return;
    list.replaceChildren();
    active = -1;
    input.removeAttribute('aria-activedescendant');
    items.forEach((value,i) => {
      const option = text('button',value);
      option.id = list.id+'-'+i;
      option.type = 'button';
      option.tabIndex = -1;
      option.setAttribute('role','option');
      option.setAttribute('aria-selected','false');
      option.onpointerdown = event => event.preventDefault();
      option.onclick = () => select(value);
      list.append(option);
    });
    if (!items.length) close();
    else {
      list.hidden = false;
      input.setAttribute('aria-expanded','true');
    }
  }
  function select(value) {
    input.value = value;
    clearDependent();
    close();
    nextField.get(input)?.focus();
  }
  function clearDependent() {
    if (input === city) street.value = '';
    if (input !== house) house.value = '';
    result.hidden = true;
  }
  input.addEventListener('focus',refresh);
  input.addEventListener('input',() => {clearDependent();refresh()});
  input.addEventListener('blur',close);
  input.addEventListener('keydown',event => {
    if (event.key === 'Escape') close();
    if (list.hidden) return;
    const items = [...list.children];
    if (['ArrowDown','ArrowUp'].includes(event.key)) {
      event.preventDefault();
      active = (active + (event.key === 'ArrowDown' ? 1 : active < 0 ? 0 : -1) + items.length) % items.length;
      items.forEach((item,i) => item.setAttribute('aria-selected',String(i===active)));
      input.setAttribute('aria-activedescendant',items[active].id);
      items[active].scrollIntoView({block:'nearest'});
    }
    if (event.key === 'Enter' && active >= 0) {event.preventDefault();select(items[active].textContent)}
  });
}
combo(city,() => suggestions(index?.cities.map(([name])=>name) ?? [],city.value,place));
combo(street,async () => suggestions(Object.keys(await loadCity(findCity())),street.value,place));
combo(house,async () => {
  const record=await loadCity(findCity());
  return suggestions([...new Set((record[findStreet(record,street.value)]?.[0] ?? []).map(([number])=>number))],house.value,houseKey);
});
function notice(message) {searchNotice.textContent=message;searchNotice.hidden=!message}
function show(heading, description) {
  result.replaceChildren(text('h2',heading),text('p',description));
  result.hidden=false;
}
const rubles = value => /^\d+(?:\.\d+)?$/u.test(value) ? Number(value).toLocaleString('ru-RU')+' ₽' : value;
function tariff(id) {
  const [tech,fee,m3,m6,m12,note] = index.terms[id];
  const detail = text('article','');
  detail.className='detail';
  detail.append(text('h3',tech || 'Условия подключения'));
  const prices = text('dl','');
  [['Плата за установку',fee],['3 месяца',m3],['6 месяцев',m6],['12 месяцев',m12]].forEach(([label,value]) => {
    if(value) prices.append(text('dt',label),text('dd',rubles(value)));
  });
  if(prices.children.length) detail.append(prices);
  if(note) {
    const details=text('details','');
    if(note.startsWith('Тип застройки')) details.open=true;
    details.append(text('summary','Комментарий к подключению'),text('p',note));
    detail.append(details);
  }
  return detail;
}
$('search').onsubmit=async event=>{
  event.preventDefault();
  const entry=findCity(), query=street.value, number=house.value;
  $('submit').disabled=true;
  try {
    const record=await loadCity(entry), name=findStreet(record,query);
    if(query!==street.value || number!==house.value || entry!==findCity()) return;
    const [houses,review]=record[name] ?? [[],[]];
    const matches=houses.filter(([value])=>houseKey(value)===houseKey(number));
    const address=[entry?.[0] ?? city.value,name ?? query,matches[0]?.[0] ?? number].join(', ');
    if(matches.length){
      show('Адрес найден',address);
      [...new Set(matches.map(([,id])=>id))].forEach(id=>result.append(tariff(id)));
    } else if(review.length){
      show('Адрес требует проверки',address);
      const descriptions=[...new Set(review.map(([part,reason])=>[part,reason].filter(Boolean).join(' — ')))];
      const details=text('details','');
      details.append(text('summary','Записи по улице'),...descriptions.map(item=>text('p',item)));
      result.append(text('p','Точное совпадение по дому отсутствует. По этой улице есть записи, которые нужно уточнить.'),details);
    } else show('Адрес не найден',address+'. Проверьте написание улицы и номер дома. Отсутствие записи не подтверждает отсутствие подключения.');
  } catch {show('Не удалось загрузить данные','Проверьте интернет-соединение и повторите поиск.')}
  finally {$('submit').disabled=false}
  result.focus({preventScroll:true});
  result.scrollIntoView({block:'nearest'});
};
$('example').onclick=()=>{
  city.value='г. Новокубанск';
  street.value='Бамовская';
  house.value='22';
  $('search').requestSubmit();
};
let installPrompt;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event});
$('install').onclick=async()=>{
  if(installPrompt){const prompt=installPrompt;installPrompt=null;await prompt.prompt()}
  else $('instructions').showModal();
};
async function init(){
  try {
    index=await json('./data/index.json');
    city.value=index.cities.find(([name])=>name==='г. Армавир')?.[0] ?? '';
    $('total').textContent=index.count.toLocaleString('ru-RU')+' записей';
    $('submit').disabled=false;
    if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
  } catch {
    show('Реестр не загрузился','Проверьте соединение и обновите страницу.');
  }
}
init();
