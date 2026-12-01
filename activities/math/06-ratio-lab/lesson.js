'use strict';

const $ = id => document.getElementById(id);
const frac = (a, b) => `<span class="frac" role="math" aria-label="${a} поділити на ${b}"><span aria-hidden="true">${a}</span><span aria-hidden="true">${b}</span></span>`;
const eq = math => `<div class="equation">${math}</div>`;
const ratio = (a, b) => `${a} : ${b}`;
const proportion = (a,b,c,d) => eq(`${frac(a,b)} = ${frac(c,d)}`);
const compare = (a,b,c,d) => {
  const outer = a*d, inner = b*c, yes = outer === inner;
  return {
    question:'Чи утворюють відношення пропорцію?', visual:eq(`${ratio(a,b)} і ${ratio(c,d)}`),
    choices:['Так','Ні'], expected:yes?0:1,
    hint:'Помнож перше число на останнє, а друге на третє. Порівняй добутки.',
    reason:`${a} · ${d} = ${outer}; ${b} · ${c} = ${inner}. Добутки ${yes?'рівні. Це пропорція.':'не рівні. Це не пропорція.'}`
  };
};
function simplify(a,b,divisor) {
  return {
    question:`Скороти відношення ${a} : ${b} до найпростіших цілих чисел.`,
    fields:['Перше число','Друге число'], expected:[a/divisor,b/divisor],
    hint:`Знайди спільний дільник обох чисел. Спробуй ${divisor}.`,
    reason:`Ділимо обидва числа на ${divisor} й отримуємо ${a/divisor} : ${b/divisor}.`,
    retry:values=>values[1]!==0&&values[0]*b===values[1]*a?'Відношення рівне початковому. Тепер скороти його до найпростіших додатних цілих чисел.':'Діли обидва числа на той самий дільник і не міняй їх місцями.'
  };
}
const fmt = n => String(n).replace('.', ',');
function unknown(a,b,c,d) {
  const values = [a,b,c,d];
  const missing = values.indexOf('x');
  const pair = missing===0||missing===3?[0,3]:[1,2];
  const other = pair[0]===0?[1,2]:[0,3];
  const multiplier = values[pair.find(i=>i!==missing)];
  const product = values[other[0]]*values[other[1]];
  const x = product/multiplier;
  return {
    question:'Знайди невідомий член пропорції.', visual:proportion(a,b,c,d), fields:['Значення x'], expected:[x],
    hint:`${pair[0]===0?'Крайні':'Середні'} члени дають ${multiplier} · x. Прирівняй цей добуток до добутку іншої пари.`,
    reason:`${multiplier} · x = ${values[other[0]]} · ${values[other[1]]} = ${product}. Тоді x = ${product} : ${multiplier} = ${fmt(x)}.`,
    nonzero:missing===1||missing===3
  };
}
const word = (question, field, expected, hint, reason) => ({question,fields:[field],expected:[expected],hint,reason});

const stages = [
  {
    short:'Відношення', title:'Збільшуй порцію, а не міцність',
    lesson:`<p>Відношення показує, як порівняти два числа діленням. У рецепті 2 : 3 означає <strong>2 мірки сиропу на 3 мірки води</strong>. Порядок важливий.</p>
    <div class="rule">Помнож або поділи обидва члени відношення на те саме ненульове число. Значення відношення не зміниться. Другий член не може бути нулем.</div>
    <div class="lab"><div class="controls" aria-label="Кількість порцій" id="batches">
    <button class="btn" type="button" data-k="1" aria-pressed="true">Одна порція</button><button class="btn" type="button" data-k="2" aria-pressed="false">Дві порції</button><button class="btn" type="button" data-k="3" aria-pressed="false">Три порції</button></div>
    <div id="bars" class="bars" aria-hidden="true"></div><p id="mix" class="lab-note" aria-live="polite"></p></div>`,
    tasks:[
      {question:'У суміші 3 мірки сиропу і 7 мірок води. Яке відношення сиропу до води?',choices:['7 : 3','3 : 7','3 : 10'],expected:1,hint:'Перше число відповідає тому, що названо першим: сиропу.',reason:'Сиропу 3 мірки, води 7, тому 3 : 7. Число 10 було б кількістю усієї суміші.'},
      simplify(12,18,6)
    ]
  },
  {
    short:'Пропорція',title:'Перевір добутки навхрест',
    lesson:`<p><strong>Пропорція</strong> — це рівність двох відношень. У записі нижче 2 і 9 — крайні члени, 3 і 6 — середні.</p>${eq('<span class="term outer">2</span> : <span class="term inner">3</span> = <span class="term inner">6</span> : <span class="term outer">9</span>')}
    <div class="rule"><strong>Основна властивість:</strong> у пропорції добуток крайніх членів дорівнює добутку середніх. І навпаки: якщо ці добутки рівні й обидва відношення визначені, це пропорція.</div>
    <div class="controls lab" style="display:flex"><button id="cross" class="btn" type="button" aria-controls="products" aria-expanded="false">Показати добутки</button></div>
    <p id="products" class="lab-note" hidden>Крайні: 2 · 9 = 18. Середні: 3 · 6 = 18. Добутки рівні.</p>`,
    tasks:[compare(4,5,12,15),compare(3,5,9,16)]
  },
  {
    short:'Невідоме x',title:'Від пропорції до рівняння',
    lesson:`<p>Перемнож крайні та середні члени. Прирівняй добутки, а потім поділи на число біля x.</p>${proportion(3,4,'x',12)}
    <div class="rule"><strong>Приклад:</strong> 3 · 12 = 4 · x → 36 = 4 · x → x = 9. Перевірка: 3 · 12 = 4 · 9 = 36.</div>`,
    tasks:[unknown('x',6,5,3),unknown(3,'x',9,12)]
  },
  {
    short:'Задачі',title:'Спочатку зістав однакові величини',
    lesson:`<p>За 3 однакові зошити заплатили 48 грн. Скільки коштуватимуть 5 за тією самою ціною?</p>
    <p>Запиши кількість зверху в обох дробах, а ціну покупки знизу.</p>${proportion(3,48,5,'x')}
    <div class="rule">3 · x = 48 · 5. Отже, x = 240 : 3 = <strong>80 грн</strong>.</div>`,
    tasks:[
      {question:'На 4 порції потрібно 6 ложок сиропу. Яка пропорція дасть x ложок на 10 таких порцій?',choices:['4:6 = x:10','4:6 = 10:x','4:10 = x:6'],expected:1,hint:'Порції в обох відношеннях мають стояти на однаковому місці.',reason:'У 4 : 6 = 10 : x обидва відношення читаються «порції до ложок сиропу».'},
      word('На 4 порції потрібно 6 ложок сиропу. Скільки ложок потрібно на 10 таких порцій?','Ложок сиропу',15,'Прирівняй 4 · x і 6 · 10.','4 · x = 60, тому x = 15 ложок.')
    ]
  },
  {
    short:'Самоперевірка',title:'Тепер завдання без зразка',
    lesson:'<p>Чотири нові завдання. Підказку можна відкрити, якщо застрягнеш. Можеш пробувати стільки разів, скільки потрібно.</p>',
    tasks:[
      simplify(15,25,5),compare(6,8,9,12),unknown(5,8,'x',12),
      word('Робот пакує 12 коробок за 4 хвилини. Скільки хвилин йому потрібно на 27 коробок за тієї самої швидкості?','Хвилин',9,'Запиши відношення «коробки до хвилин» двічі: 12 : 4 = 27 : x.','12 · x = 4 · 27 = 108. Ділимо на 12 й отримуємо 9 хвилин.')
    ]
  }
];
const tasks = stages.flatMap((stage,i)=>stage.tasks.map((task,j)=>({...task,id:`${i}-${j}`})));
const key = 'school-ratio-lab-v1';
let state = {step:0, cursors:stages.map(()=>0), done:[]};
const pos = Number.isInteger;
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if(saved&&pos(saved.step)&&saved.step>=0&&saved.step<=stages.length&&Array.isArray(saved.cursors)&&Array.isArray(saved.done)){
    state = {step:saved.step,cursors:stages.map((s,i)=>pos(saved.cursors[i])&&saved.cursors[i]>=0&&saved.cursors[i]<s.tasks.length?saved.cursors[i]:0),
      done:[...new Set(saved.done)].filter(id=>tasks.some(t=>t.id===id))};
  }
} catch { /* Lesson works even when browser storage is unavailable. */ }
function save(){try{localStorage.setItem(key,JSON.stringify(state));}catch{ /* optional local storage */ }}
function parse(raw) {
  const s = raw.trim().replace(',','.');
  if(!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s))return null;
  const n = Number(s);
  return Number.isFinite(n)?n:null;
}
function button(label,id,primary=false){return `<button type="button" class="btn${primary?' primary':''}" id="${id}">${label}</button>`;}
function progress(){
  $('track').max=tasks.length;
  $('track').value=state.done.length;
  $('count').textContent=`${state.done.length} із ${tasks.length}`;
}
function go(n){state.step=n; save(); render(); $('stage-title').focus();}
function render(){
  progress();
  $('steps').innerHTML=stages.map((s,i)=>{
    const done=s.tasks.every((_,j)=>state.done.includes(`${i}-${j}`));
    return `<button type="button" class="step" data-step="${i}" ${state.step===i?'aria-current="step"':''}><b aria-hidden="true">${done?'✓':i+1}</b> ${s.short}${done?'<span class="sr-only">, крок виконано</span>':''}</button>`;
  }).join('');
  $('steps').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>go(Number(b.dataset.step))));
  if(state.step===stages.length){renderSummary(); return;}
  const s=stages[state.step];
  $('stage').innerHTML=`<section class="card teach"><span class="label">Крок ${state.step+1} з ${stages.length}</span><h2 id="stage-title" tabindex="-1">${s.title}</h2>${s.lesson}</section><div id="practice"></div>`;
  if(state.step===0){
    const mix=k=>{
      $('bars').innerHTML='<i class="block"></i>'.repeat(k*2)+'<i class="block water"></i>'.repeat(k*3);
      $('mix').textContent=`Сироп: ${2*k}. Вода: ${3*k}. ${k===1?'Початкове відношення 2 : 3.':`Відношення ${2*k} : ${3*k} дорівнює 2 : 3.`}`;
    };
    mix(1);
    $('batches').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{
      $('batches').querySelectorAll('button').forEach(e=>e.setAttribute('aria-pressed',String(e===b))); mix(Number(b.dataset.k));
    }));
  }
  if(state.step===1)$('cross').addEventListener('click',()=>{
    $('products').hidden=!$('products').hidden;
    $('cross').setAttribute('aria-expanded',String(!$('products').hidden));
    $('cross').textContent=$('products').hidden?'Показати добутки':'Сховати добутки';
  });
  renderTask();
}
function renderTask(focus=false){
  const i=state.step, j=state.cursors[i], s=stages[i], task=tasks.find(t=>t.id===`${i}-${j}`);
  const already=state.done.includes(task.id);
  $('practice').innerHTML=`<section class="card" aria-labelledby="question">
    <span class="label">${i===4?'Самостійно':'Твоя черга'} · ${j+1} з ${s.tasks.length}</span>
    <h3 id="question" class="question" tabindex="-1">${task.question}</h3>${task.visual??''}
    ${task.choices?`<div class="answers">${task.choices.map((x,k)=>button(x,`choose-${k}`)).join('')}</div>`:
      `<div class="field">${task.fields.map((x,k)=>`<label>${x}<input id="answer-${k}" type="text" inputmode="decimal" autocomplete="off" maxlength="14"></label>`).join('')}${button('Перевірити','check',true)}</div>`}
    ${task.nonzero?'<p class="question-note">x стоїть у знаменнику, тому x ≠ 0.</p>':''}
    <button type="button" class="quiet" id="hint-button" aria-controls="hint" aria-expanded="false">Підказка</button>
    <p class="hint" id="hint" hidden>${task.hint}</p>
    <p id="feedback" class="feedback${already?' ok':''}" role="status">${already?'Вже виконано. '+task.reason:''}</p>
    </section><div class="actions">
    ${j>0?button('← Попереднє завдання','prev'):''}
    <div class="secondary">${button(j<s.tasks.length-1?'Наступне завдання →':i===4?'Результат →':'Наступний крок →','next',true)}</div></div>`;
  function feedback(ok,message){
    $('feedback').className='feedback '+(ok?'ok':'retry');
    $('feedback').textContent=message;
    if(ok&&!state.done.includes(task.id)){state.done.push(task.id);save();progress();if(s.tasks.every((_,q)=>state.done.includes(`${i}-${q}`))) $('steps').querySelector('[data-step="'+i+'"]').firstElementChild.textContent='✓';}
  }
  if(task.choices) task.choices.forEach((_,k)=>$('choose-'+k).addEventListener('click',()=>{
    task.choices.forEach((_,z)=>$('choose-'+z).setAttribute('aria-pressed',String(z===k)));
    feedback(k===task.expected,k===task.expected?'Правильно. '+task.reason:'Ще не так. '+task.hint);
  }));
  else {
    const check=()=>{
      const vals=task.fields.map((_,k)=>parse($('answer-'+k).value));
      if(vals.some(v=>v===null)){feedback(false,'Введи число в кожне поле. Для десяткового дробу можна використати кому або крапку.');return;}
      const ok=vals.every((v,k)=>v===task.expected[k]);
      feedback(ok,ok?'Правильно. '+task.reason:task.nonzero&&vals[0]===0?'Знаменник не може бути нулем. '+task.hint:task.retry?task.retry(vals):'Ще не так. '+task.hint);
    };
    $('check').addEventListener('click',check);
    task.fields.forEach((_,k)=>$('answer-'+k).addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)check();}));
  }
  $('hint-button').addEventListener('click',()=>{$('hint').hidden=!$('hint').hidden;$('hint-button').setAttribute('aria-expanded',String(!$('hint').hidden));});
  $('prev')?.addEventListener('click',()=>{state.cursors[i]--;save();renderTask(true);});
  $('next').addEventListener('click',()=>{if(j===s.tasks.length-1){go(i+1);}else{state.cursors[i]++;save();renderTask(true);}});
  if(focus)$('question').focus();
}
function renderSummary(){
  const total=state.done.length, final=stages[4].tasks.filter((_,j)=>state.done.includes(`4-${j}`)).length;
  const next=tasks.find(t=>!state.done.includes(t.id));
  $('stage').innerHTML=`<section class="card"><span class="label">Підсумок</span><h2 id="stage-title" tabindex="-1">${next?'Можна потренуватися ще':'Місію виконано!'}</h2>
  <p>Зараховано <strong>${total} з ${tasks.length}</strong> завдань. Самоперевірка: <strong>${final} з 4</strong>.</p>
  <p class="rule">У пропорції прирівняй добуток крайніх і добуток середніх. У текстовій задачі розмісти однакові величини в однакових місцях.</p></section>
  <div class="actions">${button(next?'Повернутися до невиконаного':'Повторити правила','review',true)}</div>`;
  $('review').addEventListener('click',()=>{
    if(next){const [i,j]=next.id.split('-').map(Number);state.cursors[i]=j;go(i);}else go(0);
  });
}
$('reset').addEventListener('click',()=>{
  if(window.confirm('Очистити прогрес і почати спочатку?')){
    state={step:0,cursors:stages.map(()=>0),done:[]};go(0);
  }
});
render();
