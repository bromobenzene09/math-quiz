// Math quiz with grade selection
const NUM_QUESTIONS = 10;
const quizEl = document.getElementById('quiz');
const submitBtn = document.getElementById('submit');
const retryBtn = document.getElementById('retry');
const resultEl = document.getElementById('result');
const progressEl = document.getElementById('progress');
const bestScoreEl = document.getElementById('best-score');
const sourceSelect = document.getElementById('source-select');
const levelSelect = document.getElementById('level-select');

const gradeScreen = document.getElementById('grade-screen');
const gradeButtonsPanel = gradeScreen ? gradeScreen.querySelector('#grade-buttons-panel') : null;
const gradeButtons = gradeButtonsPanel ? gradeButtonsPanel.querySelectorAll('button[data-grade]') : [];
const chapterPanel = gradeScreen ? document.getElementById('chapter-panel') : null;
const chapterButtonsContainer = chapterPanel ? document.getElementById('chapter-buttons') : null;
const chapterBackBtn = chapterPanel ? document.getElementById('chapter-back') : null;
const difficultyPanel = gradeScreen ? document.getElementById('difficulty-panel') : null;
const difficultyButtons = difficultyPanel ? difficultyPanel.querySelectorAll('button[data-difficulty]') : [];
const difficultyBackBtn = difficultyPanel ? document.getElementById('difficulty-back') : null;

let questions = [];
let answers = {}; // id -> selected value
let currentGrade = 3;
let currentDifficulty = 'all';
let currentChapter = 'all';
let pendingGrade = null;
let useBank = true; // enforce static bank-only mode
let bankQuestions = [];
let currentBankFile = '';

// DEBUG: log load
console.log('app.js loaded, gradeScreen:', !!gradeScreen, 'gradeButtons count:', (gradeButtons && gradeButtons.length) || 0);

const gradeBankMap = {
    '初一': '初一.json',
    '初二': '初二.json',
    '初三': '初三.json',
    '高一': '高一.json',
    '高二': '高二.json',
    '高三': '高三.json'
};

function randInt(min, max){ return Math.floor(Math.random()*(max-min+1))+min; }

function normalizeDifficulty(value){
    const raw = String(value || '').trim().toLowerCase();
    const map = {
        '簡單': 'easy',
        '简单': 'easy',
        'easy': 'easy',
        'e': 'easy',
        '中等': 'medium',
        'medium': 'medium',
        'm': 'medium',
        '困難': 'hard',
        '困难': 'hard',
        'hard': 'hard',
        'h': 'hard'
    };
    return map[raw] || raw || 'all';
}

function getCurrentDifficulty(){
    return normalizeDifficulty(currentDifficulty);
}

// Dynamic question generation removed. Use static per-grade banks only.

function getBankFilePaths(gradeValue){
    const gradeKey = String(gradeValue || '').trim();
    if(!gradeKey || gradeKey === 'all') {
        return Object.keys(gradeBankMap).map((key) => `../data/grades/${gradeBankMap[key]}`);
    }
    return gradeBankMap[gradeKey] ? [`../data/grades/${gradeBankMap[gradeKey]}`] : [];
}

async function loadBank(gradeValue = null){
    const bankPaths = getBankFilePaths(gradeValue || (levelSelect ? levelSelect.value : ''));
    if(bankPaths.length === 0){
        bankQuestions = [];
        currentBankFile = '';
        return;
    }

    try{
        const results = await Promise.all(bankPaths.map(async (bankPath) => {
            const res = await fetch(bankPath);
            if(!res.ok) throw new Error(`fetch failed: ${bankPath}`);
            const json = await res.json();
            return Array.isArray(json.questions) ? json.questions : [];
        }));

        bankQuestions = results.flat().map((q, index) => ({
            ...q,
            level: q.level || q.grade || q.category || '未知',
            chapter: q.chapter || q.chapterName || q.section || ''
        }));
        currentBankFile = bankPaths.join(', ');
    }catch(e){
        bankQuestions = [];
        currentBankFile = '';
        console.warn('Failed to load question bank', e);
    }
}

function renderChapterButtons(){
    if(!chapterButtonsContainer) return;
    chapterButtonsContainer.innerHTML = '';

    const chapters = Array.from(new Set(bankQuestions
        .map(q => String(q.chapter || q.chapterName || q.section || '').trim())
        .filter(Boolean)));

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.setAttribute('data-chapter', 'all');
    allBtn.textContent = '全部章節';
    allBtn.addEventListener('click', ()=>{
        currentChapter = 'all';
        if(chapterPanel) chapterPanel.hidden = true;
        if(difficultyPanel) difficultyPanel.hidden = false;
    });
    chapterButtonsContainer.appendChild(allBtn);

    chapters.forEach((chapter) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-chapter', chapter);
        btn.textContent = chapter;
        btn.addEventListener('click', ()=>{
            currentChapter = chapter;
            if(chapterPanel) chapterPanel.hidden = true;
            if(difficultyPanel) difficultyPanel.hidden = false;
        });
        chapterButtonsContainer.appendChild(btn);
    });
}

function render(){
    questions = [];

    if(useBank){
        const lvl = levelSelect ? levelSelect.value : 'all';
        const difficulty = getCurrentDifficulty();
        const chapter = currentChapter || 'all';
        let pool = bankQuestions.slice();
        if(lvl && lvl !== 'all') {
            pool = pool.filter(q => {
                const qLevel = String(q.level || q.grade || q.category || '').trim();
                return qLevel === lvl;
            });
        }
        if(chapter && chapter !== 'all'){
            pool = pool.filter(q => {
                const qChapter = String(q.chapter || q.chapterName || q.section || '').trim();
                return qChapter === chapter;
            });
        }
        if(difficulty && difficulty !== 'all'){
            pool = pool.filter(q => {
                const qDiff = normalizeDifficulty(q.difficulty || q.difficultyLevel || q.rank || '');
                return qDiff === difficulty;
            });
        }
        if(pool.length === 0){
            questions = [];
        } else {
            const n = Math.min(NUM_QUESTIONS, pool.length);
            const idxs = new Set();
            while(idxs.size < n){ idxs.add(Math.floor(Math.random()*pool.length)); }
            Array.from(idxs).forEach((i, ii)=>{
                const src = pool[i];
                const id = `bank${i}-${Date.now()}-${ii}`;
                const choices = Array.isArray(src.options) ? src.options.slice() : [];
                questions.push({
                    id,
                    text: src.question || src.text || '',
                    image: src.image || src.imageUrl || '',
                    imageAlt: src.imageAlt || src.alt || '',
                    type: 'mc',
                    choices,
                    answer: String(src.correctAnswer ?? src.answer ?? ''),
                    level: src.level || lvl || '未知',
                    chapter: src.chapter || src.chapterName || src.section || ''
                });
            });
        }
    }

    // bank-only mode; dynamic generation removed
    answers = {};
    quizEl.innerHTML = '';
    questions.forEach((q, idx) => {
        const wrap = document.createElement('fieldset');
        wrap.className = 'question';
        wrap.id = q.id;
        wrap.setAttribute('aria-labelledby', `${q.id}-label`);
        const legend = document.createElement('legend');
        legend.className = 'q-head';

        const textSpan = document.createElement('span');
        textSpan.id = `${q.id}-label`;
        textSpan.className = 'q-text';
        textSpan.textContent = `(${idx+1}) ${q.text || ''}`;
        legend.appendChild(textSpan);

        if(q.image){
            const imageWrapper = document.createElement('div');
            imageWrapper.className = 'q-image';
            const img = document.createElement('img');
            img.src = q.image;
            img.alt = q.imageAlt || `第 ${idx+1} 題圖片`;
            imageWrapper.appendChild(img);
            legend.appendChild(imageWrapper);
        }

        if(q.level || q.chapter){
            const meta = document.createElement('div');
            meta.className = 'q-meta';
            if(q.level){
                const levelBadge = document.createElement('span');
                levelBadge.className = 'q-badge q-level';
                levelBadge.textContent = `年級：${q.level}`;
                meta.appendChild(levelBadge);
            }
            if(q.chapter){
                const chapterBadge = document.createElement('span');
                chapterBadge.className = 'q-badge q-chapter';
                chapterBadge.textContent = `章節：${q.chapter}`;
                meta.appendChild(chapterBadge);
            }
            legend.appendChild(meta);
        }

        wrap.appendChild(legend);

        const choices = document.createElement('div');
        choices.className = 'choices';
        q.choices.forEach((c) => {
            const label = document.createElement('label');
            label.className = 'choice';
            label.tabIndex = 0;
            const radio = document.createElement('input');
            radio.type = 'radio';
            radio.name = q.id;
            radio.value = String(c);
            radio.setAttribute('aria-label', String(c));
            radio.addEventListener('change', ()=> {
                document.querySelectorAll(`#${q.id} .choice`).forEach(el=>el.classList.remove('selected'));
                label.classList.add('selected');
                answers[q.id] = radio.value;
            });
            label.addEventListener('keydown', (e)=>{
                if(e.code === 'Space' || e.key === ' ' || e.key === 'Enter'){
                    e.preventDefault(); radio.checked = true; radio.dispatchEvent(new Event('change'));
                }
            });
            label.appendChild(radio);
            const txt = document.createElement('span');
            txt.textContent = String(c);
            label.appendChild(txt);
            choices.appendChild(label);
        });
        wrap.appendChild(choices);
        quizEl.appendChild(wrap);
    });
    progressEl.textContent = `題目：0 / ${questions.length}`;
    resultEl.textContent = '';
    submitBtn.disabled = false;
    retryBtn.hidden = true;
    updateBestDisplay();
}

function grade(){
    let correctCount = 0;
    const total = questions.length;
    questions.forEach(q=>{
        const el = document.getElementById(q.id);
        const selected = answers[q.id] ?? null;
        const choiceLabels = el.querySelectorAll('.choice');
        choiceLabels.forEach(label=>{
            label.classList.remove('correct','incorrect','selected');
            const input = label.querySelector('input');
            if(input.value === q.answer) label.classList.add('correct');
            if(selected && input.value === selected && input.value !== q.answer) label.classList.add('incorrect');
            if(selected && input.value === selected) label.classList.add('selected');
        });
        if(selected === q.answer) correctCount++;
    });
    progressEl.textContent = `題目：${correctCount} / ${total}`;
    resultEl.innerHTML = `得分：${correctCount} / ${total} <div class="feedback">詳細答案已標示 (綠=正確，紅=錯誤)。</div>`;
    submitBtn.disabled = true;
    retryBtn.hidden = false;
    saveBest(correctCount, total);
    updateBestDisplay();
}

function saveBest(score, total){
    try{
        const key = 'math_quiz_best';
        const raw = localStorage.getItem(key);
        let obj = raw ? JSON.parse(raw) : {score:0,total:total};
        if(score > (obj.score||0)){
            obj = {score, total};
            localStorage.setItem(key, JSON.stringify(obj));
        }
    }catch(e){}
}

function updateBestDisplay(){
    try{
        const raw = localStorage.getItem('math_quiz_best');
        if(raw){
            const obj = JSON.parse(raw);
            bestScoreEl.textContent = `最佳分數：${obj.score} / ${obj.total}`;
        } else {
            bestScoreEl.textContent = `最佳分數：0 / ${questions.length || NUM_QUESTIONS}`;
        }
    }catch(e){
        bestScoreEl.textContent = `最佳分數：0 / ${questions.length || NUM_QUESTIONS}`;
    }
}

submitBtn.addEventListener('click', ()=>{
    const answered = Object.keys(answers).length;
    if(answered < questions.length){
        if(!confirm(`你只回答了 ${answered} / ${questions.length} 題，要仍然提交嗎？`)) return;
    }
    grade();
});

retryBtn.addEventListener('click', ()=>{
    // show grade selection again to allow switching grade on retry
    if(gradeScreen) gradeScreen.style.display = 'flex';
});

if(gradeButtons && gradeButtons.length){
    gradeButtons.forEach(btn=>{
        btn.addEventListener('click', async ()=>{
            pendingGrade = btn.getAttribute('data-grade');
            currentChapter = 'all';
            if(levelSelect) levelSelect.value = pendingGrade;
            if(gradeButtonsPanel) gradeButtonsPanel.hidden = true;
            if(chapterPanel) chapterPanel.hidden = false;
            if(difficultyPanel) difficultyPanel.hidden = true;
            await loadBank(pendingGrade);
            renderChapterButtons();
        });
    });
}

if(gradeScreen) {
    gradeScreen.style.display = 'flex';
    if(chapterPanel) chapterPanel.hidden = true;
    if(difficultyPanel) difficultyPanel.hidden = true;
} else {
    (async ()=>{
        await loadBank();
        render();
    })();
}

// Bind level control (always load bank on change)
if(levelSelect){
    levelSelect.addEventListener('change', async ()=>{
        await loadBank();
        render();
    });
}

if(chapterBackBtn){
    chapterBackBtn.addEventListener('click', ()=>{
        if(chapterPanel) chapterPanel.hidden = true;
        if(gradeButtonsPanel) gradeButtonsPanel.hidden = false;
        if(difficultyPanel) difficultyPanel.hidden = true;
    });
}
if(difficultyButtons && difficultyButtons.length){
    difficultyButtons.forEach(btn=>{
        btn.addEventListener('click', async ()=>{
            currentDifficulty = normalizeDifficulty(btn.getAttribute('data-difficulty'));
            if(pendingGrade){
                // always treat selected grade as bank key; generator removed
                useBank = true;
                if(levelSelect) levelSelect.value = pendingGrade;
                await loadBank(pendingGrade);
                pendingGrade = null;
            }
            if(gradeScreen) gradeScreen.style.display = 'none';
            if(chapterPanel) chapterPanel.hidden = true;
            if(difficultyPanel) difficultyPanel.hidden = true;
            if(gradeButtonsPanel) gradeButtonsPanel.hidden = false;
            render();
        });
    });
}
if(difficultyBackBtn){
    difficultyBackBtn.addEventListener('click', ()=>{
        if(difficultyPanel) difficultyPanel.hidden = true;
        if(chapterPanel) chapterPanel.hidden = false;
    });
}