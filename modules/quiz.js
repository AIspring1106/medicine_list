const __volatileStore = new Map();
function getSharedDatabase(){
  try { if(window.parent && window.parent !== window && window.parent.AppDB) return window.parent.AppDB; } catch(e) {}
  return null;
}
const safeLocalStorage = {
  getItem(key){
    if(__volatileStore.has(key)) return __volatileStore.get(key);
    try { const db=getSharedDatabase(); return db ? db.getRaw(key) : window.localStorage.getItem(key); }
    catch(e) { return null; }
  },
  setItem(key, value){
    const v = String(value);
    try { const db=getSharedDatabase(); if(db) db.setRaw(key,v); else window.localStorage.setItem(key,v); }
    catch(e) { __volatileStore.set(key, v); }
  },
  removeItem(key){
    try { const db=getSharedDatabase(); if(db) db.removeRaw(key); else window.localStorage.removeItem(key); } catch(e) {}
    __volatileStore.delete(key);
  }
};

const STORAGE_HISTORY = 'pharm_quiz_history_v2';
const STORAGE_ACTIVE_SESSION = 'pharm_quiz_active_session_v1';
const STORAGE_WRONG_LOG = 'pharm_quiz_recent_wrong_v1';
const PATTERNS = [
  { key:'sales_to_generic', label:'販売名 → 一般名', ask:'salesName', ans:'genericName' },
  { key:'generic_to_sales', label:'一般名 → 販売名', ask:'genericName', ans:'salesName' },
  { key:'sales_to_effect', label:'販売名 → 薬効', ask:'salesName', ans:'effect' },
  { key:'effect_to_sales', label:'薬効 → 販売名', ask:'effect', ans:'salesName' },
  { key:'generic_to_effect', label:'一般名 → 薬効', ask:'genericName', ans:'effect' },
  { key:'effect_to_generic', label:'薬効 → 一般名', ask:'effect', ans:'genericName' },
];

const MAX_NORMAL_QUESTIONS = 108;
const MAX_HISTORY_ITEMS = 10;
const MAX_RECENT_WRONG = 1000;
const MAX_VISIBLE_WRONG = 10;

const els = {
  homeScreen:document.getElementById('homeScreen'),
  quizScreen:document.getElementById('quizScreen'),
  resultScreen:document.getElementById('resultScreen'),
  dataInput:document.getElementById('dataInput'),
  loadBtn:document.getElementById('loadBtn'),
  startBtn:document.getElementById('startBtn'),
  reviewWrongResultBtn:document.getElementById('reviewWrongResultBtn'),
  reviewAllWrongResultBtn:document.getElementById('reviewAllWrongResultBtn'),
  clearHistoryBtn:document.getElementById('clearHistoryBtn'),
  toggleWrongBtn:document.getElementById('toggleWrongBtn'),
  clearWrongBtn:document.getElementById('clearWrongBtn'),
  homeBtnTop:document.getElementById('homeBtnTop'),
  backHomeBtn:document.getElementById('backHomeBtn'),
  retryBtn:document.getElementById('retryBtn'),
  endBtn:document.getElementById('endBtn'),
  mainActionBtn:document.getElementById('mainActionBtn'),
  answerInput:document.getElementById('answerInput'),
  questionText:document.getElementById('questionText'),
  patternText:document.getElementById('patternText'),
  feedbackBox:document.getElementById('feedbackBox'),
  progressFill:document.getElementById('progressFill'),
  quizCounter:document.getElementById('quizCounter'),
  srcSales:document.getElementById('srcSales'),
  srcGeneric:document.getElementById('srcGeneric'),
  srcEffect:document.getElementById('srcEffect'),
  historyArea:document.getElementById('historyArea'),
  wrongHomeArea:document.getElementById('wrongHomeArea'),
  wrongCountBadge:document.getElementById('wrongCountBadge'),
  resultScore:document.getElementById('resultScore'),
  resultAccuracy:document.getElementById('resultAccuracy'),
  resultAnswered:document.getElementById('resultAnswered'),
  resultWrongArea:document.getElementById('resultWrongArea'),
  resultNote:document.getElementById('resultNote'),
  loadStatus:document.getElementById('loadStatus'),
  patternList:document.getElementById('patternList'),
  orderModeSelect:document.getElementById('orderModeSelect'),
  rangeModeSelect:document.getElementById('rangeModeSelect'),
  rangeInput:document.getElementById('rangeInput'),
  bookmarkedOnlyStart:document.getElementById('bookmarkedOnlyStart'),
  quizBookmarkPicker:document.getElementById('quizBookmarkPicker'),
  quizBookmarkOptions:document.getElementById('quizBookmarkOptions'),
  quizBookmarkCount:document.getElementById('quizBookmarkCount'),
  reviewAllWrongHomeBtn:document.getElementById('reviewAllWrongHomeBtn'),
  questionWrongCount:document.getElementById('questionWrongCount'),
  pauseBtn:document.getElementById('pauseBtn'),
  pauseDialog:document.getElementById('sessionPauseDialog'),
  pauseResumeBtn:document.getElementById('pauseResumeBtn'),
  pauseReturnMenuBtn:document.getElementById('pauseReturnMenuBtn')
};

const state = {
  items: [],
  selectedPatterns: new Set(PATTERNS.map(p=>p.key)),
  questions: [],
  currentIndex: 0,
  completedCount: 0,
  score: 0,
  answeredCount: 0,
  sessionWrongs: [],
  revealed: false,
  currentQuestion: null,
  reviewMode: 'normal',
  orderMode: 'random',
  rangeMode: 'all',
  rangeInput: '',
  bookmarkedOnly: false,
  selectedBookmarkKeys: new Set(),
  bookmarkRecords: [],
};

let showWrongList = false;
let quizSessionStatus = 'active';
let lastAnswerResult = null;

function readSavedQuizSession(){
  try{
    const raw=safeLocalStorage.getItem(STORAGE_ACTIVE_SESSION);
    if(!raw)return null;
    const record=JSON.parse(raw);
    if(!record||record.schema!==1||!Array.isArray(record.questions)||!record.questions.length)return null;
    if(!['active','paused','result'].includes(record.status))return null;
    return record;
  }catch(error){return null;}
}
function saveQuizSession(status=quizSessionStatus, resultRecord=null){
  if(!state.questions.length)return false;
  quizSessionStatus=status;
  const snapshot={
    schema:1,mode:'quiz',status,page:status==='result'?'result':'quiz',
    items:state.items,questions:state.questions,currentIndex:state.currentIndex,
    completedCount:state.completedCount,score:state.score,answeredCount:state.answeredCount,
    sessionWrongs:state.sessionWrongs,revealed:state.revealed,
    currentAnswer:els.answerInput?.value||'',lastAnswerResult,
    reviewMode:state.reviewMode,orderMode:state.orderMode,rangeMode:state.rangeMode,rangeInput:state.rangeInput,
    bookmarkedOnly:state.bookmarkedOnly,selectedBookmarkKeys:[...state.selectedBookmarkKeys],
    resultRecord,savedAt:Date.now()
  };
  try{safeLocalStorage.setItem(STORAGE_ACTIVE_SESSION,JSON.stringify(snapshot));}catch(error){console.warn('Quiz session could not be saved:',error);}
  try{window.parent?.AppShell?.refreshSessionControls?.();}catch(error){}
  return true;
}
function clearSavedQuizSession(){
  safeLocalStorage.removeItem(STORAGE_ACTIVE_SESSION);
  quizSessionStatus='active';lastAnswerResult=null;
  try{window.parent?.AppShell?.refreshSessionControls?.();}catch(error){}
}
function renderSavedAnswerResult(q, result){
  if(!q||!result)return;
  const userAnswer=String(result.userAnswer||'');
  const correctRaw=result.correctRaw ?? q.item[q.pattern.ans];
  const ok=!!result.ok;
  state.revealed=true;
  els.answerInput.value=userAnswer;
  els.answerInput.readOnly=true;
  els.answerInput.disabled=false;
  els.feedbackBox.style.display='block';
  els.feedbackBox.className='feedback '+(ok?'correct':'incorrect');
  const totalWrongCount=cumulativeWrongCount(q);
  renderQuestionWrongCount(q,!ok);
  const wrongCountText=ok?'':`<div class="small">この問題の累積誤答回数: <b>${totalWrongCount}回誤答</b></div>`;
  els.feedbackBox.innerHTML=ok
    ? `<div class="title">正解</div><div class="small">入力: ${escapeHtml(userAnswer)}</div><div>正答: <b>${escapeHtml(displayJoined(correctRaw))}</b></div>`
    : `<div class="title">不正解</div><div class="small">入力: ${escapeHtml(userAnswer)}</div><div>正答: <b>${escapeHtml(displayJoined(correctRaw))}</b></div><div class="small">別解: ${escapeHtml(displayJoined(correctRaw))}</div>${wrongCountText}`;
  updateActionButtonState();
}
function restoreSavedQuizSession(record=readSavedQuizSession(), forceResume=false){
  if(!record||record.mode!=='quiz')return false;
  const restoredQuestions=record.questions.map(entry=>{
    const pattern=PATTERNS.find(item=>item.key===entry?.pattern?.key);
    return entry?.item&&pattern?{...entry,pattern}:null;
  }).filter(Boolean);
  if(!restoredQuestions.length)return false;
  state.items=Array.isArray(record.items)?record.items:[];
  state.questions=restoredQuestions;
  state.currentIndex=Math.min(Math.max(0,Number(record.currentIndex)||0),state.questions.length-1);
  state.completedCount=Math.max(0,Number(record.completedCount)||0);
  state.score=Math.max(0,Number(record.score)||0);
  state.answeredCount=Math.max(0,Number(record.answeredCount)||0);
  state.sessionWrongs=Array.isArray(record.sessionWrongs)?record.sessionWrongs:[];
  state.reviewMode=['normal','sessionWrong','allWrong'].includes(record.reviewMode)?record.reviewMode:'normal';
  state.orderMode=record.orderMode==='ordered'?'ordered':'random';
  state.rangeMode=record.rangeMode==='custom'?'custom':'all';
  state.rangeInput=String(record.rangeInput||'');
  state.bookmarkedOnly=!!record.bookmarkedOnly;
  state.selectedBookmarkKeys=new Set(Array.isArray(record.selectedBookmarkKeys)?record.selectedBookmarkKeys:[]);
  state.currentQuestion=null;
  lastAnswerResult=record.lastAnswerResult||null;
  quizSessionStatus=forceResume?'active':record.status;
  if(els.orderModeSelect)els.orderModeSelect.value=state.orderMode;
  if(els.rangeModeSelect)els.rangeModeSelect.value=state.rangeMode;
  if(els.rangeInput)els.rangeInput.value=state.rangeInput;
  if(els.bookmarkedOnlyStart)els.bookmarkedOnlyStart.checked=state.bookmarkedOnly;
  if(record.status==='result'&&record.resultRecord){
    renderResult(record.resultRecord);
    showScreen('result');
  }else{
    showScreen('quiz');
    renderQuestion();
    els.answerInput.value=String(record.currentAnswer||'');
    if(record.revealed&&lastAnswerResult)renderSavedAnswerResult(state.currentQuestion,lastAnswerResult);
    else updateActionButtonState();
    if(quizSessionStatus==='paused'&&els.pauseDialog&&!els.pauseDialog.open){try{els.pauseDialog.showModal();}catch(error){els.pauseDialog.setAttribute('open','');}}
    if(forceResume&&els.pauseDialog?.open)els.pauseDialog.close();
  }
  if(forceResume){quizSessionStatus='active';saveQuizSession('active');}
  try{window.parent?.AppShell?.refreshSessionControls?.();}catch(error){}
  return true;
}
function pauseQuizSession(returnToMenu=false){
  if(!state.questions.length||!els.quizScreen.classList.contains('active'))return;
  saveQuizSession('paused');
  if(returnToMenu){
    if(els.pauseDialog?.open)els.pauseDialog.close();
    showScreen('home');
    return;
  }
  if(els.pauseDialog&&!els.pauseDialog.open){try{els.pauseDialog.showModal();}catch(error){els.pauseDialog.setAttribute('open','');}}
}
function resumeQuizSession(){
  if(els.pauseDialog?.open)els.pauseDialog.close();
  quizSessionStatus='active';
  if(!els.quizScreen.classList.contains('active'))showScreen('quiz');
  saveQuizSession('active');
}

function escapeHtml(s){
  return String(s)
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'",'&#39;');
}

function showScreen(name){
  if(name==='home'){
    try{ if(window.parent && window.parent !== window && window.parent.AppShell){ window.parent.AppShell.returnToMenu('quiz'); return; } }catch(e){}
  }
  [els.homeScreen, els.quizScreen, els.resultScreen].forEach(el=>el.classList.remove('active'));
  if(name==='home') els.homeScreen.classList.add('active');
  if(name==='quiz') els.quizScreen.classList.add('active');
  if(name==='result') els.resultScreen.classList.add('active');
  if(name==='home') renderHome();
}

function loadHistory(){
  try{return JSON.parse(safeLocalStorage.getItem(STORAGE_HISTORY) || '[]');}
  catch{return [];}
}

function saveHistory(history){
  safeLocalStorage.setItem(STORAGE_HISTORY, JSON.stringify(history.slice(0, MAX_HISTORY_ITEMS)));
}

function loadWrongLog(){
  try{
    const current = JSON.parse(safeLocalStorage.getItem(STORAGE_WRONG_LOG) || '[]');
    if(Array.isArray(current) && current.length) return current;
    const legacy = JSON.parse(safeLocalStorage.getItem('pharm_quiz_wrong_log_v7') || '[]');
    if(Array.isArray(legacy) && legacy.length){
      safeLocalStorage.setItem(STORAGE_WRONG_LOG, JSON.stringify(legacy.slice(0, MAX_RECENT_WRONG)));
      return legacy;
    }
    return [];
  }
  catch{return [];}
}

function saveWrongLog(log){
  safeLocalStorage.setItem(STORAGE_WRONG_LOG, JSON.stringify(log.slice(0, MAX_RECENT_WRONG)));
}

function parseRows(text){
  if(!window.MedicineCsvReader?.parseRecords) throw new Error('CSV解析機能を読み込めませんでした。ページを再読み込みしてください。');
  const records = window.MedicineCsvReader.parseRecords(text);
  const items = [];
  for(const columns of records){
    if(!Array.isArray(columns) || columns.length < 3) continue;
    const salesName = String(columns[0] ?? '').trim();
    const genericName = String(columns[1] ?? '').trim();
    const effect = columns.slice(2).join(',').trim();
    if(salesName && genericName && effect) items.push({ salesName, genericName, effect });
  }
  return dedupeRows(items);
}

function rowKey(item){
  return [item.salesName, item.genericName, item.effect].join('\u0001');
}

function dedupeRows(items){
  const map = new Map();
  for(const item of items){
    const key = rowKey(item);
    if(!map.has(key)) map.set(key, item);
  }
  return [...map.values()];
}

function splitByCommaOnly(value){
  return String(value ?? '').split(/[,，]/).map(s=>s.trim()).filter(Boolean);
}

function normalizeText(value){
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    // 文字と数字だけを残し、記号・空白・区切り文字をすべて除去
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function compareAnswer(user, correctRaw, pattern = null){
  const userNorm = normalizeText(user);
  if(!userNorm) return false;

  const options = splitByCommaOnly(correctRaw)
    .map(normalizeText)
    .filter(Boolean);

  return options.includes(userNorm);
}

function displayJoined(value){
  const parts = [...new Set(splitByCommaOnly(value))];
  return parts.length ? parts.join(' / ') : '-';
}

function renderPatternCheckboxes(){
  els.patternList.innerHTML = '';
  PATTERNS.forEach(p=>{
    const label = document.createElement('label');
    label.className = 'check';
    label.innerHTML = `
      <input type="checkbox" ${state.selectedPatterns.has(p.key) ? 'checked' : ''} data-pattern="${p.key}">
      <div><b>${escapeHtml(p.label)}</b><span>この方向で出題します</span></div>
    `;
    els.patternList.appendChild(label);
  });
  els.patternList.querySelectorAll('input[type="checkbox"]').forEach(cb=>{
    cb.addEventListener('change',()=>{
      const key = cb.getAttribute('data-pattern');
      if(cb.checked) state.selectedPatterns.add(key);
      else state.selectedPatterns.delete(key);
    });
  });
}

function getSelectedPatterns(){
  return PATTERNS.filter(p=>state.selectedPatterns.has(p.key));
}

function groupWrongRecords(records){
  const map = new Map();
  for(const w of records){
    const key = JSON.stringify([
      w.source?.salesName || '',
      w.source?.genericName || '',
      w.source?.effect || '',
      w.patternKey || '',
    ]);
    if(!map.has(key)){
      map.set(key, {...w, count: 0});
    }
    map.get(key).count += 1;
  }
  return [...map.values()];
}

function selectRowsByRange(items, mode = state.rangeMode, rangeText = state.rangeInput){
  if(mode !== 'custom') return items.slice();
  const raw = String(rangeText || '').trim();
  if(!raw) throw new Error('カスタム範囲を入力してください。入力例：1-10,21-30');
  const indices = new Set();
  for(const part of raw.split(/[,，]/)){
    const match = part.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if(!match) throw new Error(`範囲「${part.trim()}」の形式が正しくありません。例：1-10,21-30`);
    const start = Number(match[1]), end = match[2] ? Number(match[2]) : start;
    if(!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start)
      throw new Error(`範囲「${part.trim()}」が正しくありません。開始行は1以上、終了行は開始行以上にしてください。`);
    if(end > items.length) throw new Error(`指定範囲「${part.trim()}」がデータ件数（${items.length}件）を超えています。`);
    for(let n=start;n<=end;n++) indices.add(n-1);
  }
  return [...indices].sort((a,b)=>a-b).map(i=>items[i]);
}
function shuffleArray(values){
  const out=[...values];
  for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
  return out;
}
function syncSelectionControls(){
  state.orderMode = els.orderModeSelect?.value === 'ordered' ? 'ordered' : 'random';
  state.rangeMode = els.rangeModeSelect?.value === 'custom' ? 'custom' : 'all';
  state.rangeInput = els.rangeInput?.value || '';
  if(els.rangeInput) els.rangeInput.disabled = state.rangeMode !== 'custom';
  if(els.quizBookmarkPicker) els.quizBookmarkPicker.classList.toggle('hidden', !state.bookmarkedOnly);
}
function renderQuizBookmarkOptions(){
  if(!els.quizBookmarkOptions) return;
  els.quizBookmarkOptions.innerHTML='';
  const records=state.bookmarkRecords || [];
  if(!records.length){els.quizBookmarkOptions.innerHTML='<div class="muted">ブックマークがありません。</div>';}
  for(const b of records){
    const label=document.createElement('label'); label.className='bookmarkFilterOption';
    const cb=document.createElement('input'); cb.type='checkbox'; cb.checked=state.selectedBookmarkKeys.has(b.key); cb.dataset.key=b.key;
    cb.addEventListener('change',()=>{if(cb.checked)state.selectedBookmarkKeys.add(b.key);else state.selectedBookmarkKeys.delete(b.key);renderQuizBookmarkOptions();});
    const text=document.createElement('span'); const title=document.createElement('strong'); title.textContent=b.name || b.patternLabel || 'ブックマーク';
    const small=document.createElement('small'); small.textContent=`${b.patternLabel || b.patternKey}｜${displayJoined(b.item?.salesName)} / ${displayJoined(b.item?.genericName)}`;
    text.append(title,small); label.append(cb,text); els.quizBookmarkOptions.appendChild(label);
  }
  if(els.quizBookmarkCount) els.quizBookmarkCount.textContent=`${state.selectedBookmarkKeys.size}件選択`;
  if(els.bookmarkedOnlyStart) els.bookmarkedOnlyStart.checked=state.bookmarkedOnly;
  if(els.quizBookmarkPicker) els.quizBookmarkPicker.classList.toggle('hidden',!state.bookmarkedOnly);
}
function buildBookmarkedQuestions(items, patterns, orderMode = state.orderMode){
  const allowed=new Set(items.map(rowKey));
  const chosen=(state.bookmarkRecords||[]).filter(b=>state.selectedBookmarkKeys.has(b.key) && allowed.has(rowKey(b.item||{})) && patterns.some(p=>p.key===b.patternKey));
  const unique=[...new Map(chosen.map(b=>[`${rowKey(b.item)}::${b.patternKey}`,b])).values()];
  const ordered=orderMode==='ordered'
    ? unique.sort((a,b)=>items.findIndex(x=>rowKey(x)===rowKey(a.item))-items.findIndex(x=>rowKey(x)===rowKey(b.item)) || patterns.findIndex(p=>p.key===a.patternKey)-patterns.findIndex(p=>p.key===b.patternKey))
    : shuffleArray(unique);
  if(!ordered.length) throw new Error('選択した範囲・出題方向に該当するブックマークがありません。');
  return ordered.slice(0,MAX_NORMAL_QUESTIONS).map(b=>({item:items.find(x=>rowKey(x)===rowKey(b.item)),pattern:PATTERNS.find(p=>p.key===b.patternKey)||PATTERNS[0],wrongCount:0}));
}

function buildNormalQuestions(items, patterns, maxCount = MAX_NORMAL_QUESTIONS, orderMode = state.orderMode){
  if(!items.length) throw new Error('問題の元データがありません。');
  if(!patterns.length) throw new Error('出題パターンを1つ以上選んでください。');
  const count=Math.min(maxCount,items.length);
  const source=orderMode==='ordered'?[...items]:shuffleArray(items);
  return source.slice(0,count).map(item=>({item,pattern:patterns[Math.floor(Math.random()*patterns.length)],wrongCount:0}));
}

function buildReviewQuestionsFromWrongs(wrongs){
  const grouped = groupWrongRecords(wrongs || []);
  if(!grouped.length) throw new Error('復習できる誤答がありません。');
  return grouped.map(w=>({
    item: w.source,
    pattern: PATTERNS.find(p=>p.key === w.patternKey) || PATTERNS[0],
    wrongCount: w.count || 0,
  }));
}

function prepareQuiz(mode = 'normal', wrongSource = null){
  const loaded = parseRows(els.dataInput.value);
  if(loaded.length) state.items = loaded;

  state.reviewMode = mode;
  state.score = 0;
  state.answeredCount = 0;
  state.completedCount = 0;
  state.currentIndex = 0;
  state.revealed = false;
  state.currentQuestion = null;
  state.sessionWrongs = [];

  if(mode === 'normal'){
    const patterns = getSelectedPatterns();
    if(!state.items.length){
      alert('データが読み込まれていません。統合メニューでCSVファイルを読み込んでください。');
      return false;
    }
    let selectedItems;
    try { selectedItems = selectRowsByRange(state.items); }
    catch(error) { alert(error.message); return false; }
    if(!selectedItems.length){alert('指定範囲に該当する医薬品がありません。');return false;}
    try {
      state.questions = state.bookmarkedOnly
        ? buildBookmarkedQuestions(selectedItems,patterns,state.orderMode)
        : buildNormalQuestions(selectedItems,patterns,MAX_NORMAL_QUESTIONS,state.orderMode);
    } catch(error) { alert(error.message || '問題を作成できませんでした。'); return false; }
    return true;
  }

  const sourceWrongs = wrongSource ? wrongSource.slice() : loadWrongLog();
  try{
    state.questions = buildReviewQuestionsFromWrongs(sourceWrongs);
    return true;
  }catch(err){
    alert(err.message || '開始できませんでした。');
    return false;
  }
}

function startQuiz(mode = 'normal', wrongSource = null){
  if(!prepareQuiz(mode, wrongSource)) return;
  quizSessionStatus='active';lastAnswerResult=null;
  showScreen('quiz');
  renderQuestion();
  saveQuizSession('active');
  els.answerInput.focus();
}

function updateActionButtonState(){
  if(state.revealed){
    els.mainActionBtn.disabled = false;
    els.mainActionBtn.textContent = (state.currentIndex === state.questions.length - 1) ? '結果へ' : '次へ';
    return;
  }
  const hasAnswer = els.answerInput.value.trim().length > 0;
  els.mainActionBtn.disabled = !hasAnswer;
  els.mainActionBtn.textContent = '答えを表示';
}

function cumulativeWrongCount(question){
  if(!question) return 0;
  const key=rowKey(question.item);
  return loadWrongLog().filter(w=>rowKey(w.source||{})===key && w.patternKey===question.pattern.key).length;
}
function renderQuestionWrongCount(question, justWrong=false){
  if(!els.questionWrongCount) return;
  const count=cumulativeWrongCount(question);
  els.questionWrongCount.hidden=count===0;
  els.questionWrongCount.textContent=count?(justWrong?`${count}回誤答（累計）`:`過去の誤答：${count}回`):'';
}

function renderQuestion(){
  const q = state.questions[state.currentIndex];
  if(!q) return;
  state.currentQuestion = q;
  state.revealed = false;
  els.answerInput.value = '';
  els.answerInput.disabled = false;
  els.answerInput.readOnly = false;
  els.feedbackBox.style.display = 'none';
  els.feedbackBox.className = 'feedback';
  els.quizCounter.textContent = `${state.currentIndex + 1} / ${state.questions.length}`;
  els.progressFill.style.width = `${(state.completedCount / state.questions.length) * 100}%`;
  els.questionText.textContent = displayJoined(q.item[q.pattern.ask]);
  els.patternText.textContent = q.pattern.label;
  renderQuestionWrongCount(q);
  els.srcSales.textContent = displayJoined(q.item.salesName);
  els.srcGeneric.textContent = displayJoined(q.item.genericName);
  els.srcEffect.textContent = displayJoined(q.item.effect);
  updateActionButtonState();
}

function addWrongRecord(q, userAnswer, correctRaw){
  const record = {
    time: new Date().toISOString(),
    source: q.item,
    patternKey: q.pattern.key,
    patternLabel: q.pattern.label,
    askField: q.pattern.ask,
    askedText: displayJoined(q.item[q.pattern.ask]),
    userAnswer: userAnswer || '（未入力）',
    correctText: displayJoined(correctRaw),
  };
  state.sessionWrongs.push(record);
  const log = loadWrongLog();
  log.push(record);
  saveWrongLog(log);
}

function revealAnswer(){
  if(state.revealed || !state.currentQuestion) return;
  const q = state.currentQuestion;
  const userAnswer = els.answerInput.value.trim();
  if(!userAnswer) return;
  const correctRaw = q.item[q.pattern.ans];
  const ok = compareAnswer(userAnswer, correctRaw, q.pattern);

  state.revealed = true;
  state.answeredCount += 1;
  if(ok) state.score += 1;
  else addWrongRecord(q, userAnswer, correctRaw);
  lastAnswerResult={userAnswer,correctRaw,ok};

  els.answerInput.readOnly = true;
  els.answerInput.disabled = false;
  els.feedbackBox.style.display = 'block';
  els.feedbackBox.className = 'feedback ' + (ok ? 'correct' : 'incorrect');
  const totalWrongCount = cumulativeWrongCount(q);
  renderQuestionWrongCount(q, !ok);
  const wrongCountText = ok ? '' : `<div class="small">この問題の累積誤答回数: <b>${totalWrongCount}回誤答</b></div>`;
  els.feedbackBox.innerHTML = ok
    ? `<div class="title">正解</div><div class="small">入力: ${escapeHtml(userAnswer)}</div><div>正答: <b>${escapeHtml(displayJoined(correctRaw))}</b></div>`
    : `<div class="title">不正解</div><div class="small">入力: ${escapeHtml(userAnswer)}</div><div>正答: <b>${escapeHtml(displayJoined(correctRaw))}</b></div><div class="small">別解: ${escapeHtml(displayJoined(correctRaw))}</div>${wrongCountText}`;

  updateActionButtonState();
  saveQuizSession('active');
  els.answerInput.focus();
}

function nextQuestionOrResult(){
  if(!state.revealed){
    revealAnswer();
    return;
  }
  state.completedCount += 1;
  if(state.currentIndex >= state.questions.length - 1){
    finishQuiz();
    return;
  }
  state.currentIndex += 1;
  lastAnswerResult=null;
  renderQuestion();
  saveQuizSession('active');
  els.answerInput.focus();
}

function finishQuiz(){
  const total = state.answeredCount;
  const accuracy = total ? (state.score / total) * 100 : 0;
  const record = {
    time: new Date().toISOString(),
    score: state.score,
    total,
    accuracy,
    reviewMode: state.reviewMode,
  };
  const history = loadHistory();
  history.unshift(record);
  saveHistory(history);
  saveQuizSession('result',record);
  renderResult(record);
  showScreen('result');
}

function finishEarly(){
  if(!state.questions.length) return;
  const total = state.answeredCount;
  const accuracy = total ? (state.score / total) * 100 : 0;
  const record = {
    time: new Date().toISOString(),
    score: state.score,
    total,
    accuracy,
    reviewMode: state.reviewMode,
    earlyFinish: true,
  };
  const history = loadHistory();
  history.unshift(record);
  saveHistory(history);
  saveQuizSession('result',record);
  renderResult(record);
  showScreen('result');
}

function renderWrongList(container, list){
  container.innerHTML = '';
  const rows = list.slice(0, MAX_VISIBLE_WRONG);
  if(!rows.length){
    container.innerHTML = '<div class="muted">間違えた問題はありません。</div>';
    return;
  }
  for(const w of rows){
    const el = document.createElement('div');
    el.className = 'item';
    el.innerHTML = `
      <div class="itemTop">
        <div class="itemTitle">${escapeHtml(w.patternLabel || '問題')}</div>
        <span class="badge bad">誤答 ${escapeHtml(String(w.count || 1))}回</span>
      </div>
      <div class="itemMeta">問題: ${escapeHtml(w.askedText || displayJoined(w.source?.[PATTERNS.find(p=>p.key===w.patternKey)?.ask || 'salesName']))}</div>
      <div class="itemMeta">あなたの入力: ${escapeHtml(w.userAnswer || '（復習一覧では省略）')}</div>
      <div class="itemMeta">正答: <b>${escapeHtml(w.correctText || '-')}</b></div>
      <div class="itemMeta">この問題の誤答回数: <b>${escapeHtml(String(w.count || 1))}</b></div>
    `;
    container.appendChild(el);
  }
}

function renderHistory(){
  const history = loadHistory().slice(0, MAX_HISTORY_ITEMS);
  els.historyArea.innerHTML = '';
  if(!history.length){
    els.historyArea.innerHTML = '<div class="muted">まだ履歴はありません。</div>';
    return;
  }
  history.forEach((h, i)=>{
    const when = new Date(h.time);
    const timeText = isNaN(when.getTime()) ? '不明な日時' : when.toLocaleString('ja-JP');
    const el = document.createElement('div');
    el.className = 'item';
    el.innerHTML = `
      <div class="itemTop">
        <div class="itemTitle">${i + 1}. ${escapeHtml(timeText)}${h.reviewMode === 'allWrong' ? '（総復習）' : h.reviewMode === 'sessionWrong' ? '（誤答復習）' : ''}${h.earlyFinish ? '（途中終了）' : ''}</div>
        <span class="badge good">${escapeHtml((h.accuracy || 0).toFixed(1))}%</span>
      </div>
      <div class="itemMeta">正解数: <b>${escapeHtml(String(h.score || 0))}</b> / <b>${escapeHtml(String(h.total || 0))}</b></div>
      <div class="itemMeta">正答率: <b>${escapeHtml((h.accuracy || 0).toFixed(1))}%</b></div>
    `;
    els.historyArea.appendChild(el);
  });
}

function updateReviewButtons(){
  const currentWrongCount = groupWrongRecords(state.sessionWrongs).length;
  const allWrongCount = groupWrongRecords(loadWrongLog()).length;

  // 結果側: その場で表示されている誤答がある時だけ復習可能
  els.reviewWrongResultBtn.disabled = currentWrongCount === 0;
  els.reviewAllWrongResultBtn.disabled = allWrongCount === 0;
  if(els.reviewAllWrongHomeBtn) els.reviewAllWrongHomeBtn.disabled = allWrongCount === 0;
}

function renderHome(){
  const wrongAllGrouped = groupWrongRecords(loadWrongLog()).slice(0, MAX_VISIBLE_WRONG);
  els.wrongCountBadge.textContent = `${wrongAllGrouped.length}件`;
  renderHistory();
  if(showWrongList) renderWrongList(els.wrongHomeArea, wrongAllGrouped);
  else els.wrongHomeArea.innerHTML = '<div class="muted">「表示 / 非表示」で一覧を開けます。</div>';
  els.loadStatus.textContent = state.items.length
    ? `${state.items.length}件のデータを読み込み済み${loadHistory().length ? ` / 履歴 ${loadHistory().length}件` : ''}`
    : '未読み込み';
  updateReviewButtons();
}

function renderResult(record){
  els.resultScore.textContent = `正解 ${record.score} / ${record.total}`;
  els.resultAccuracy.textContent = `正答率 ${(record.total ? record.accuracy : 0).toFixed(1)}%`;
  els.resultAnswered.textContent = `解答済み ${record.total}`;
  els.resultNote.textContent = record.total
    ? (record.earlyFinish ? '途中終了の結果を保存しました。' : 'この結果は履歴に保存されました。')
    : '解答済みがないため、集計対象はありませんでした。';
  const groupedSessionWrong = groupWrongRecords(state.sessionWrongs);
  renderWrongList(els.resultWrongArea, groupedSessionWrong);
  renderHome();
  els.reviewWrongResultBtn.disabled = groupedSessionWrong.length === 0;
}

function loadData(){
  state.items = parseRows(els.dataInput.value);
  els.loadStatus.textContent = state.items.length ? `${state.items.length}件のデータを読み込みました` : '読み込み失敗: 3列のデータが見つかりません';
  renderHome();
}

function handleMainAction(){
  if(state.revealed) nextQuestionOrResult();
  else revealAnswer();
}

function retryQuiz(){
  if(!state.items.length){
    alert('先にデータを読み込んでください。');
    showScreen('home');
    return;
  }
  startQuiz('normal');
}

function clearWrongLog(){
  if(!confirm('直近の誤答をすべて消去しますか？')) return;
  safeLocalStorage.removeItem(STORAGE_WRONG_LOG);
  safeLocalStorage.removeItem('pharm_quiz_wrong_log_v7');
  state.sessionWrongs = [];
  renderHome();
  try { window.parent?.AppShell?.refreshWrongList?.(); } catch(error) {}
}

function startReviewFromResultWrong(){
  const source = state.sessionWrongs.slice();
  if(groupWrongRecords(source).length === 0){
    alert('復習できる誤答がありません。');
    return;
  }
  startQuiz('sessionWrong', source);
}

function startReviewFromAllWrong(){
  const source = loadWrongLog().slice();
  if(groupWrongRecords(source).length === 0){
    alert('復習できる誤答がありません。');
    return;
  }
  startQuiz('allWrong', source);
}

function handleEnterAsClick(){
  if(!els.quizScreen.classList.contains('active')) return;
  els.mainActionBtn.click();
}

document.addEventListener('keydown', e=>{
  if(e.key !== 'Enter') return;
  if(!els.quizScreen.classList.contains('active')) return;
  e.preventDefault();
  handleEnterAsClick();
});

function resetCurrentQuizSessionState(){
  state.questions=[];state.currentQuestion=null;state.currentIndex=0;
  state.completedCount=0;state.score=0;state.answeredCount=0;state.sessionWrongs=[];
  state.revealed=false;state.currentAnswer='';lastAnswerResult=null;
}
function clearLoadedMedicineData(navigateHome=true){
  // 親統合アプリの保存値を消し、クイズ側の入力・件数・進行中状態も消去する。
  state.items=[];resetCurrentQuizSessionState();state.reviewMode='normal';
  clearSavedQuizSession();
  if(els.dataInput) els.dataInput.value='';
  renderHome();
  if(navigateHome) showScreen('home');
  return true;
}

const clearMedicineDataBtn=document.getElementById('clearMedicineDataBtn');
if(clearMedicineDataBtn) clearMedicineDataBtn.addEventListener('click',()=>{
  if(!confirm('入力済みの医薬品データと件数表示を削除しますか？学習履歴・誤答・ブックマークは残ります。')) return;
  try { if(window.parent && window.parent!==window && window.parent.AppShell?.clearMedicineData) window.parent.AppShell.clearMedicineData(); else clearLoadedMedicineData(); } catch(error){ console.error(error); alert('データを削除できませんでした。'); }
});
els.loadBtn.addEventListener('click', loadData);
els.startBtn.addEventListener('click', ()=>startQuiz('normal'));
if(els.reviewAllWrongHomeBtn) els.reviewAllWrongHomeBtn.addEventListener('click', startReviewFromAllWrong);
if(els.orderModeSelect) els.orderModeSelect.addEventListener('change', syncSelectionControls);
if(els.rangeModeSelect) els.rangeModeSelect.addEventListener('change', syncSelectionControls);
if(els.rangeInput) els.rangeInput.addEventListener('input', syncSelectionControls);
if(els.bookmarkedOnlyStart) els.bookmarkedOnlyStart.addEventListener('change',()=>{state.bookmarkedOnly=els.bookmarkedOnlyStart.checked;renderQuizBookmarkOptions();});
els.reviewWrongResultBtn.addEventListener('click', startReviewFromResultWrong);
els.reviewAllWrongResultBtn.addEventListener('click', startReviewFromAllWrong);
els.clearHistoryBtn.addEventListener('click', ()=>{
  if(!confirm('履歴をすべて消去しますか？')) return;
  safeLocalStorage.removeItem(STORAGE_HISTORY);
  renderHome();
});
els.toggleWrongBtn.addEventListener('click', ()=>{
  showWrongList = !showWrongList;
  renderHome();
});
els.clearWrongBtn.addEventListener('click', clearWrongLog);
els.homeBtnTop.addEventListener('click', ()=>pauseQuizSession(true));
els.backHomeBtn.addEventListener('click', ()=>{clearSavedQuizSession();resetCurrentQuizSessionState();showScreen('home');});
if(els.pauseBtn)els.pauseBtn.addEventListener('click',()=>pauseQuizSession(false));
if(els.pauseResumeBtn)els.pauseResumeBtn.addEventListener('click',resumeQuizSession);
if(els.pauseReturnMenuBtn)els.pauseReturnMenuBtn.addEventListener('click',()=>pauseQuizSession(true));
els.retryBtn.addEventListener('click', retryQuiz);
els.endBtn.addEventListener('click', finishEarly);
els.mainActionBtn.addEventListener('click', handleMainAction);
els.answerInput.addEventListener('input', ()=>{updateActionButtonState();if(state.questions.length)saveQuizSession('active');});
window.addEventListener('pagehide',()=>{if(state.questions.length)saveQuizSession(quizSessionStatus);});



renderPatternCheckboxes();
syncSelectionControls();
renderQuizBookmarkOptions();
renderHome();

window.appBridge = {
  setSetup(data, patterns, orderMode='random', rangeMode='all', rangeInput='', bookmarkedOnly=false, selectedBookmarkKeys=[], bookmarkRecords=[]){
    els.dataInput.value = String(data || '');
    state.selectedPatterns = new Set(patterns || PATTERNS.map(p=>p.key));
    state.orderMode=orderMode==='ordered'?'ordered':'random';
    state.rangeMode=rangeMode==='custom'?'custom':'all';
    state.rangeInput=String(rangeInput||'');
    state.bookmarkedOnly=!!bookmarkedOnly;
    state.selectedBookmarkKeys=new Set(Array.isArray(selectedBookmarkKeys)?selectedBookmarkKeys:[]);
    state.bookmarkRecords=Array.isArray(bookmarkRecords)?bookmarkRecords:[];
    if(els.orderModeSelect)els.orderModeSelect.value=state.orderMode;
    if(els.rangeModeSelect)els.rangeModeSelect.value=state.rangeMode;
    if(els.rangeInput)els.rangeInput.value=state.rangeInput;
    if(els.bookmarkedOnlyStart)els.bookmarkedOnlyStart.checked=state.bookmarkedOnly;
    renderPatternCheckboxes(); syncSelectionControls(); renderQuizBookmarkOptions(); loadData();
    return state.items.length;
  },
  launch(data, patterns, orderMode='random', rangeMode='all', rangeInput='', bookmarkedOnly=false, selectedBookmarkKeys=[], bookmarkRecords=[]){
    this.setSetup(data, patterns, orderMode, rangeMode, rangeInput, bookmarkedOnly, selectedBookmarkKeys, bookmarkRecords);
    startQuiz('normal');
  },
  startAllWrongReview(){ startReviewFromAllWrong(); },
  getSessionInfo(){
    const record=readSavedQuizSession();
    if(!record)return {available:false,status:null,summary:''};
    const patterns=[...new Set(record.questions.map(entry=>entry?.pattern?.label||entry?.pattern?.key).filter(Boolean))];
    const patternText=patterns.length>2?`${patterns.slice(0,2).join('・')}ほか${patterns.length-2}種`:patterns.join('・');
    const reviewText=record.reviewMode==='allWrong'?'誤答の総復習'
      :record.reviewMode==='sessionWrong'?'今回の誤答復習'
      :record.bookmarkedOnly?'ブックマーク対象の出題':'通常出題';
    const current=Math.min(record.questions.length,Math.max(1,Number(record.currentIndex)||0)+1);
    const answered=Math.max(0,Number(record.answeredCount)||0);
    const summary=`内容：${reviewText}／${patternText||'全出題パターン'}｜進捗：${current} / ${record.questions.length}問目（回答済み ${answered}問）`;
    return {available:record.status==='paused',status:record.status,summary};
  },
  resumeSavedSession(){return restoreSavedQuizSession(readSavedQuizSession(),true);},
  clearSavedSession(){
    clearSavedQuizSession();
    resetCurrentQuizSessionState();
    return true;
  },
  refresh(){ renderHome(); },
  clearMedicineData(){ return clearLoadedMedicineData(false); },
  getHistory(){ return loadHistory().map(x=>({...x})); },
  getWrongs(){ return loadWrongLog().map(x=>JSON.parse(JSON.stringify(x))); },
  getWrongCount(item, patternKey){const key=rowKey(item||{});return loadWrongLog().filter(w=>rowKey(w.source||{})===key&&w.patternKey===patternKey).length;},
  clearHistory(){ safeLocalStorage.removeItem(STORAGE_HISTORY); renderHome(); },
  clearWrongs(){
    safeLocalStorage.removeItem(STORAGE_WRONG_LOG);
    safeLocalStorage.removeItem('pharm_quiz_wrong_log_v7');
    state.sessionWrongs=[]; renderHome(); try{window.parent?.AppShell?.refreshWrongList?.();}catch(error){}
  }
};

// 再読み込み時は保存済みの問題配列を復元し、ランダム順を再生成しません。
const savedQuizSession=readSavedQuizSession();
if(savedQuizSession)restoreSavedQuizSession(savedQuizSession,false);
