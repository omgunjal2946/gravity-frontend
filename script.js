window.CONFIG = {
  BASE_URL: "https://gravity-production-1d0f.up.railway.app",
  WS_URL: "https://gravity-production-1d0f.up.railway.app/ws"
};
console.log("CONFIG LOADED:", window.CONFIG);

// ========== DOM UTILS ==========
function showLoader() {
    let loader = document.getElementById('global-loader');
    if(!loader) {
        loader = document.createElement('div');
        loader.id = 'global-loader';
        loader.innerHTML = '<div class="spinner"></div>';
        document.body.appendChild(loader);
    }
    loader.classList.remove('hidden');
}

function hideLoader() {
    const loader = document.getElementById('global-loader');
    if(loader) loader.classList.add('hidden');
}

// ========== TOAST SYSTEM ==========
function initToastContainer() {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        document.body.appendChild(container);
    }
    return container;
}

function showToast(message, type = 'info') {
    const container = initToastContainer();
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span class="toast-message">${message}</span>`;
    
    container.appendChild(toast);
    
    // Trigger slide-in reflow
    setTimeout(() => toast.classList.add('show'), 10);
    
    // Auto-dismiss
    setTimeout(() => {
        toast.classList.remove('show');
        toast.classList.add('hide');
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

// ========== API WRAPPER ==========
function getToken() { return localStorage.getItem('token'); }

async function apiCall(endpoint, method = 'GET', body = null) {
    showLoader();
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    
    const options = { method, headers };
    if (body) options.body = JSON.stringify(body);
    
    try {
        const response = await fetch(`${window.CONFIG.BASE_URL}/api${endpoint}`, options);
        hideLoader();
        
        if (!response.ok) {
            console.error(`API Error [${method} ${endpoint}]: Status ${response.status}`);
            if(response.status === 401) {
                showToast("Session expired. Please log in again.", "error");
                localStorage.clear();
                window.location.href = 'login.html';
                throw new Error("Unauthorized");
            }
            if(response.status === 403) {
                showToast("Access forbidden to this resource.", "error");
                throw new Error("Forbidden");
            }
            throw new Error(`API Error: ${response.status}`);
        }
        
        const text = await response.text();
        return text ? JSON.parse(text) : {};
    } catch (err) {
        hideLoader();
        console.error("API ERROR:", err);
        throw err;
    }
}

function logout() {
    localStorage.clear();
    showToast("Logged out successfully", "info");
    setTimeout(() => window.location.href = 'index.html', 500);
}

// ========== AUTHENTICATION ==========
async function registerUser(e, explicitRole, redirectUrl) {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    
    try {
        const data = await apiCall('/auth/register', 'POST', {email, password, role: explicitRole});
        localStorage.setItem('token', data.token);
        localStorage.setItem('role', data.role);
        localStorage.setItem('email', data.email);
        
        showToast("Registration successful!", "success");
        setTimeout(() => {
            window.location.href = redirectUrl;
        }, 800);
    } catch(err) {
        showToast("Registration failed. Email might be in use.", "error");
    }
}

async function loginUser(e, expectedRole, redirectUrl) {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    
    try {
        const data = await apiCall('/auth/login', 'POST', {email, password});
        
        // Safety check: Don't let a student login via the teacher portal
        if(data.role !== expectedRole) {
            showToast(`Error: This account is a ${data.role}. Please use the correct login page.`, "error");
            return;
        }

        localStorage.setItem('token', data.token);
        localStorage.setItem('role', data.role);
        localStorage.setItem('email', data.email);
        
        showToast(`Welcome back!`, "success");
        setTimeout(() => {
            window.location.href = redirectUrl;
        }, 800);
    } catch(err) {
        showToast("Login failed. Check your credentials.", "error");
    }
}

// ========== COMMON DASHBOARD ==========
function requireRole(expectedRole) {
    const role = localStorage.getItem('role');
    if (!role) {
        window.location.href = 'login.html';
        return false;
    }
    if (role !== expectedRole) {
        window.location.href = 'login.html';
        return false;
    }
    
    document.getElementById('nav-user').innerText = localStorage.getItem('email');
    return true;
}

// ========== TEACHER DASHBOARD ==========
async function loadTeacherDashboard() {
    if(!requireRole('TEACHER')) return;
    
    try {
        const quizzes = await apiCall('/quiz/all');
        const list = document.getElementById('quiz-list');
        list.innerHTML = '';
        
        if (!quizzes || quizzes.length === 0) {
            list.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 2rem;">No quizzes created yet. Create a Quiz above!</div>';
            return;
        }
        
        quizzes.forEach(q => {
            list.innerHTML += `<div class="glass-card glass-card-sm">
                <h3>${q.title}</h3>
                <p>Type: <span class="badge ${q.quizType === 'LIVE' ? 'badge-live' : ''}">${q.quizType}</span></p>
                <div class="flex-between" style="margin-top: 1rem;">
                    <span style="color: var(--text-muted); font-size: 0.8rem;">ID: <strong>${q.id}</strong></span>
                    <button class="btn btn-sm btn-secondary" onclick="openQuestionModal('${q.id}')">+ Add Question</button>
                </div>
            </div>`;
        });
    } catch(e) {
        showToast("Failed to fetch quizzes.", "error");
    }
}

async function createQuiz(e) {
    e.preventDefault();
    const title = document.getElementById('quiz-title').value;
    const type = document.getElementById('quiz-type').value;
    
    try {
        await apiCall('/teacher/quiz', 'POST', { title, quizType: type, totalDuration: 30 });
        showToast("Arena dynamically provisioned!", "success");
        e.target.reset(); // clear form
        await loadTeacherDashboard(); // instant reload
    } catch(e) {
        showToast("Failure to create Quiz.", "error");
    }
}

function openQuestionModal(quizId) {
    document.getElementById('modal-quiz-id').value = quizId;
    document.getElementById('question-modal').classList.remove('hidden');
}

function closeQuestionModal() {
    document.getElementById('question-modal').classList.add('hidden');
}

async function submitQuestion(e) {
    e.preventDefault();
    const quizId = document.getElementById('modal-quiz-id').value;
    const questionText = document.getElementById('q-text').value;
    const optionA = document.getElementById('q-opt-a').value;
    const optionB = document.getElementById('q-opt-b').value;
    const optionC = document.getElementById('q-opt-c').value;
    const optionD = document.getElementById('q-opt-d').value;
    const correctAnswer = document.getElementById('q-correct').value;
    
    const payload = { quizId, questionText, optionA, optionB, optionC, optionD, correctAnswer, timeLimit: 30, difficulty: 'MEDIUM' };
    
    try {
        await apiCall('/teacher/question', 'POST', payload);
        showToast("Question successfully appended into Arena pool!", "success");
        e.target.reset();
        closeQuestionModal();
    } catch (e) {
        showToast("Failed to sync question.", "error");
    }
}

// ========== STUDENT DASHBOARD ==========
async function loadStudentDashboard() {
    if(!requireRole('STUDENT')) return;
    
    try {
        const quizzes = await apiCall('/quiz/all');
        const list = document.getElementById('quiz-list');
        list.innerHTML = '';
        
        if (!quizzes || quizzes.length === 0) {
            list.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 2rem;">No visible quizzes are available. Check back soon.</div>';
            return;
        }

        quizzes.forEach(q => {
            list.innerHTML += `<div class="glass-card glass-card-sm">
                <h3>${q.title}</h3>
                <p>Type: <span class="badge ${q.quizType === 'LIVE' ? 'badge-live' : ''}">${q.quizType}</span></p>
                <div style="margin-top: 1rem;">
                    <button class="btn btn-sm" onclick="joinQuizById(${q.id})">Join Quiz</button>
                </div>
            </div>`;
        });
    } catch(e) {
        showToast("Failed to sync arena lists.", "error");
    }
}

async function joinQuizDirect(e) {
    e.preventDefault();
    const quizId = document.getElementById('join-code').value;
    await joinQuizById(quizId);
}

async function joinQuizById(quizId) {
    try {
        await apiCall(`/student/quiz/${quizId}/start`, 'POST');
        showToast("Arena Accessed Successfully!", "success");
        setTimeout(() => window.location.href = `quiz.html?id=${quizId}`, 500);
    } catch(e) {
        showToast("Failed to join arena - check code or auth.", "error");
    }
}


// ========== SOCKET LIVE INSTANTIATION ==========
let stompClient;
if (!window.stompClientInitialized) {
    stompClient = null;
    window.stompClientInitialized = true;
}
let currentQuestionId = null;
let timerInterval = null;
let hasAnswered = false;

function connectQuiz() {
    const quizId = new URLSearchParams(window.location.search).get('id');
    const token = getToken();
    const role = localStorage.getItem('role');
    if(!quizId || !token) return;

    if(role === 'TEACHER') {
        const tControls = document.getElementById('teacher-controls');
        if(tControls) tControls.classList.remove('hidden');
    }

    const socket = new SockJS(window.CONFIG.WS_URL);
    stompClient = Stomp.over(socket);
    
    stompClient.connect({'Authorization': 'Bearer ' + token}, function(frame) {
        showToast('Socket handshake cleared. Live.', 'success');
        
        // Listen for new questions rendering
        stompClient.subscribe(`/topic/quiz/${quizId}`, function(msg) {
            const questionData = JSON.parse(msg.body);
            showQuestion(questionData);
        });

        // Listen for end-of-round result data mapping
        stompClient.subscribe(`/topic/quiz/${quizId}/results`, function(msg) {
            const resultsData = JSON.parse(msg.body);
            showResults(resultsData);
        });
    }, function(error) {
        console.error(error);
        showToast('Socket connection interrupted.', 'error');
    });
}

function showQuestion(q) {
    currentQuestionId = q.questionId;
    hasAnswered = false;
    
    const ui = document.getElementById('question-ui');
    const resultsUi = document.getElementById('results-ui');
    
    // Smooth transition
    resultsUi.classList.add('hidden');
    ui.style.opacity = '0';
    ui.classList.remove('hidden');
    setTimeout(() => { ui.style.opacity = '1'; }, 50);

    document.getElementById('q-text').innerText = q.questionText;
    document.getElementById('opt-a').innerText = "A. " + q.optionA;
    document.getElementById('opt-b').innerText = "B. " + q.optionB;
    document.getElementById('opt-c').innerText = "C. " + q.optionC;
    document.getElementById('opt-d').innerText = "D. " + q.optionD;
    
    const cards = document.querySelectorAll('.option-card');
    cards.forEach(c => {
        c.classList.remove('selected');
        c.style.pointerEvents = 'auto'; // Re-enable clicks
        c.style.opacity = '1';
    });
    
    startTimer(q.timeLimit || 30);
}

function startTimer(seconds) {
    const bar = document.getElementById('timer-bar');
    if(!bar) return;
    
    // reset visual
    bar.style.transition = 'none';
    bar.style.width = '100%';
    
    setTimeout(() => {
        bar.style.transition = `width ${seconds}s linear`;
        bar.style.width = '0%';
    }, 50);
}

function selectAnswer(answer, el) {
    if (hasAnswered) return;
    const role = localStorage.getItem('role');
    if (role === 'TEACHER') {
        showToast("Teachers cannot participate in solving.", "info");
        return; 
    }

    hasAnswered = true;
    const cards = document.querySelectorAll('.option-card');
    cards.forEach(c => {
        c.style.pointerEvents = 'none'; // Lock all options
        if(c !== el) c.style.opacity = '0.5'; // Dim others
    });
    el.classList.add('selected');
    
    const quizId = new URLSearchParams(window.location.search).get('id');
    const payload = {
        questionId: currentQuestionId,
        selectedAnswer: answer,
        timeTakenMs: 1000 
    };
    stompClient.send(`/app/quiz/${quizId}/answer`, {}, JSON.stringify(payload));
    showToast("Answer transmitted securely.", "info");
}

function teacherSendNextQuestion() {
    const quizId = new URLSearchParams(window.location.search).get('id');
    const qId = prompt("Enter specific Question ID from DB to broadcast:"); 
    if(!qId) return;
    stompClient.send(`/app/quiz/${quizId}/nextQuestion/${qId}`, {}, "");
    showToast(`Broadcasting Question sequence.`, "info");
}

function teacherShowResults() {
    const quizId = new URLSearchParams(window.location.search).get('id');
    if(!currentQuestionId) {
        showToast('Cannot calculate - No active question.', 'error');
        return;
    }
    stompClient.send(`/app/quiz/${quizId}/results/${currentQuestionId}`, {}, "");
}

function showResults(data) {
    const ui = document.getElementById('question-ui');
    const resultsUi = document.getElementById('results-ui');
    
    ui.classList.add('hidden');
    resultsUi.style.opacity = '0';
    resultsUi.classList.remove('hidden');
    setTimeout(() => { resultsUi.style.opacity = '1'; }, 50);
    
    document.getElementById('correct-ans').innerText = data.correctAnswer;
    
    const lb = document.getElementById('leaderboard-list');
    lb.innerHTML = '';
    data.leaderboard.forEach((entry, idx) => {
        lb.innerHTML += `<li>${idx+1}. <strong>${entry.username}</strong> - ${entry.score} pts</li>`;
    });
}
