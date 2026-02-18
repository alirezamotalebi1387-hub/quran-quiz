(function() {
    // --- State Management ---
    const APP_KEY = 'noor_hedayat_app_weekly_v2_rbac_support'; // Version bump
    
    // Initial State Structure
    const defaultState = {
        users: [], // { id, firstName, lastName, fatherName, nationalId, password, ageGroup, birthYear, score: 0, answers: {} }
        judges: [], // { id, name, nationalId, password, assignedAgeGroup }
        config: {
            headerTitle: "ترنم قرآن",
            moralNote: "هر هفته فرصتی تازه برای یادگیری کلام خداست.",
            daysLocked: [false, true, true], 
        },
        questions: [], // { id, day, type, text, points, isBomb, claimedBy: null, ageGroup: '7-11' }
        answers: [], // { id, userId, questionId, day, content, status: 'pending'|'approved'|'rejected', scoreAwarded: 0 }
        supportMessages: [] // { id, userId, content, reply, timestamp, replyTimestamp }
    };

    let state = loadState();
    let currentUser = null; // { ...user/judge, role: 'user' | 'judge' | 'superadmin' }
    let adminQFilter = 'all'; // Local state for admin view filtering

    // --- Helper Functions ---

    function loadState() {
        const stored = localStorage.getItem(APP_KEY);
        if (stored) {
            const parsed = JSON.parse(stored);
            // Ensure config matches new structure if migrating (safety check)
            if (!parsed.config.daysLocked || parsed.config.daysLocked.length !== 3) {
                 parsed.config.daysLocked = [false, true, true];
            }
            if (parsed.config && parsed.config.headerTitle === "مسابقه هفتگی نور هدایت") {
                parsed.config.headerTitle = "ترنم قرآن";
            }
            return { 
                ...defaultState, 
                ...parsed, 
                config: { ...defaultState.config, ...parsed.config },
                questions: parsed.questions || [],
                users: parsed.users || [],
                judges: parsed.judges || [],
                answers: parsed.answers || [],
                supportMessages: parsed.supportMessages || []
            };
        }
        
        // Seed initial data for demo
        const initialState = JSON.parse(JSON.stringify(defaultState));
        initialState.questions.push(
            { id: 'q1', day: 1, type: 'text', text: 'اولین سوره قرآن چه نام دارد؟', points: 10, isBomb: false, ageGroup: '7-11' },
            { id: 'q2', day: 1, type: 'bomb', text: 'نام دیگر سوره حمد چیست؟ (سوال بمب)', points: 50, isBomb: true, claimedBy: null, ageGroup: '12-17' }
        );
        return initialState;
    }

    function saveState() {
        localStorage.setItem(APP_KEY, JSON.stringify(state));
    }

    function generateId() {
        return Math.random().toString(36).substr(2, 9);
    }

    // Helper to convert Persian/Arabic digits to English
    function toEnglishDigits(str) {
        if (!str) return '';
        const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
        const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
        
        return str.toString()
            .replace(/[۰-۹]/g, function(w) { return persianDigits.indexOf(w); })
            .replace(/[٠-٩]/g, function(w) { return arabicDigits.indexOf(w); });
    }

    function showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;
        
        const toast = document.createElement('div');
        const colors = {
            success: 'bg-green-600',
            error: 'bg-red-600',
            info: 'bg-brand-teal',
            warning: 'bg-brand-gold text-brand-dark'
        };
        
        toast.className = `${colors[type] || colors.info} text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 transform transition-all duration-300 translate-y-10 opacity-0`;
        toast.innerHTML = `<span class="font-bold">${message}</span>`;
        
        container.appendChild(toast);
        
        // Animation
        setTimeout(() => toast.classList.remove('translate-y-10', 'opacity-0'), 10);
        
        setTimeout(() => {
            toast.classList.add('translate-y-10', 'opacity-0');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    function createParticleBackground() {
        const container = document.getElementById('particles');
        if (!container) return;
        container.innerHTML = ''; // Clear existing
        const particleCount = 15;
        
        for (let i = 0; i < particleCount; i++) {
            const p = document.createElement('div');
            p.classList.add('particle');
            p.style.left = `${Math.random() * 100}vw`;
            p.style.width = `${Math.random() * 5 + 2}px`;
            p.style.height = p.style.width;
            p.style.animationDuration = `${Math.random() * 10 + 10}s`;
            p.style.animationDelay = `${Math.random() * 5}s`;
            container.appendChild(p);
        }
    }

    // Global File Handler for Custom Input
    window.handleFileSelect = (input, labelId) => {
        const label = document.getElementById(labelId);
        if (input.files && input.files.length > 0) {
            label.textContent = `فایل انتخاب شد: ${input.files[0].name}`;
            label.classList.remove('text-gray-400');
            label.classList.add('text-white');
            label.classList.remove('italic');
        } else {
            label.textContent = 'هنوز فایلی انتخاب نشده...';
            label.classList.add('text-gray-400');
            label.classList.remove('text-white');
            label.classList.add('italic');
        }
    };

    // --- Authentication ---

    function login(nationalId, password) {
        // 1. Super Admin Check
        if (nationalId === '1275537839' && password === 'alireza.mf1387') {
            currentUser = { role: 'superadmin', firstName: 'مدیر', lastName: 'کل' };
            renderAdminDashboard('questions'); // Super Admin defaults to Questions
            return;
        }

        // 2. Judge Check
        const judge = state.judges.find(j => j.nationalId === nationalId && j.password === password);
        if (judge) {
            currentUser = { ...judge, role: 'judge', firstName: judge.name, lastName: '(داور)' };
            renderAdminDashboard('answers'); // Judge defaults strictly to Answers
            return;
        }

        // 3. User Check
        const user = state.users.find(u => u.nationalId === nationalId && u.password === password);
        if (user) {
            currentUser = { ...user, role: 'user' };
            renderUserDashboard();
        } else {
            showToast('کد ملی یا رمز عبور اشتباه است', 'error');
        }
    }

    function register(data) {
        if (state.users.some(u => u.nationalId === data.nationalId)) {
            showToast('این کد ملی قبلاً ثبت شده است', 'error');
            return;
        }

        const newUser = {
            id: generateId(),
            ...data,
            score: 0,
            answers: {}
        };

        state.users.push(newUser);
        saveState();
        showToast('ثبت نام با موفقیت انجام شد. وارد شوید.', 'success');
        renderLogin();
    }

    // --- Views ---

    const app = document.getElementById('app');

    function renderLogin() {
        app.innerHTML = `
            <div class="glass p-8 rounded-2xl w-full max-w-md fade-in text-center">
                <div class="flex justify-center mb-6">
                    <i data-lucide="moon" class="w-16 h-16 text-brand-gold"></i>
                </div>
                <h1 class="text-3xl font-bold mb-8 text-brand-teal">ترنم قرآن</h1>
                
                <form id="loginForm" class="space-y-4">
                    <input type="text" id="loginNID" placeholder="کد ملی (۱۰ رقم)" class="w-full bg-brand-surface border border-gray-600 rounded-lg px-4 py-3 focus:outline-none focus:border-brand-teal transition text-center" dir="ltr">
                    <input type="password" id="loginPass" placeholder="رمز عبور" class="w-full bg-brand-surface border border-gray-600 rounded-lg px-4 py-3 focus:outline-none focus:border-brand-teal transition text-center" dir="ltr">
                    
                    <button type="submit" class="w-full bg-brand-teal hover:bg-teal-600 text-white font-bold py-3 rounded-lg transition shadow-lg shadow-teal-500/20">
                        ورود به سامانه
                    </button>
                </form>

                <div class="mt-6 border-t border-gray-700 pt-4">
                    <p class="text-sm text-gray-400">حساب کاربری ندارید؟</p>
                    <button id="btnGoRegister" class="text-brand-gold hover:text-yellow-300 font-bold mt-2">ثبت نام کنید</button>
                </div>
            </div>
        `;
        lucide.createIcons();

        document.getElementById('loginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            let nid = document.getElementById('loginNID').value;
            const pass = document.getElementById('loginPass').value;
            
            // Normalize digits before login check
            nid = toEnglishDigits(nid).trim();

            if(!nid || !pass) return showToast('لطفا همه فیلدها را پر کنید', 'warning');
            login(nid, pass);
        });

        document.getElementById('btnGoRegister').addEventListener('click', renderRegister);
    }

    function renderRegister() {
        app.innerHTML = `
            <div class="glass p-8 rounded-2xl w-full max-w-lg fade-in">
                <h2 class="text-2xl font-bold mb-6 text-center text-brand-teal">ایجاد حساب کاربری</h2>
                
                <form id="registerForm" class="space-y-4">
                    <div class="grid grid-cols-2 gap-4">
                        <input type="text" id="regName" placeholder="نام" class="bg-brand-surface border border-gray-600 rounded-lg px-4 py-3 focus:outline-none focus:border-brand-teal">
                        <input type="text" id="regLName" placeholder="نام خانوادگی" class="bg-brand-surface border border-gray-600 rounded-lg px-4 py-3 focus:outline-none focus:border-brand-teal">
                    </div>
                    
                    <input type="text" id="regFatherName" placeholder="نام پدر" class="w-full bg-brand-surface border border-gray-600 rounded-lg px-4 py-3 focus:outline-none focus:border-brand-teal">

                    <input type="text" id="regNID" placeholder="کد ملی (۱۰ رقم)" maxlength="10" class="w-full bg-brand-surface border border-gray-600 rounded-lg px-4 py-3 focus:outline-none focus:border-brand-teal text-left" dir="ltr">
                    
                    <input type="password" id="regPass" placeholder="رمز عبور (حداقل ۸ کاراکتر)" minlength="8" class="w-full bg-brand-surface border border-gray-600 rounded-lg px-4 py-3 focus:outline-none focus:border-brand-teal text-left" dir="ltr">
                    
                    <div>
                        <label class="block text-sm text-gray-400 mb-2">سال تولد</label>
                        <input type="text" id="regBirthYear" placeholder="مثلا: ۱۳۹۰" maxlength="4" class="w-full bg-brand-surface border border-gray-600 rounded-lg px-4 py-3 focus:outline-none focus:border-brand-teal text-center" dir="ltr">
                    </div>

                    <button type="submit" class="w-full bg-brand-teal hover:bg-teal-600 text-white font-bold py-3 rounded-lg transition mt-4">
                        ثبت نام
                    </button>
                </form>

                <div class="mt-4 text-center">
                    <button id="btnBackLogin" class="text-gray-400 hover:text-white text-sm">بازگشت به ورود</button>
                </div>
            </div>
        `;

        document.getElementById('registerForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const name = document.getElementById('regName').value.trim();
            const lname = document.getElementById('regLName').value.trim();
            const fatherName = document.getElementById('regFatherName').value.trim();
            let nid = document.getElementById('regNID').value;
            const pass = document.getElementById('regPass').value.trim();
            let birthYearStr = document.getElementById('regBirthYear').value;

            // Normalize digits
            nid = toEnglishDigits(nid).trim();
            birthYearStr = toEnglishDigits(birthYearStr).trim();

            if (!name || !lname || !fatherName || !nid || !pass || !birthYearStr) return showToast('همه فیلدها الزامی هستند', 'error');
            
            // Validations
            if (nid.length !== 10 || isNaN(nid)) return showToast('کد ملی باید ۱۰ رقم عدد باشد', 'error');
            if (pass.length < 8) return showToast('رمز عبور باید حداقل ۸ کاراکتر باشد', 'error');
            
            const birthYear = parseInt(birthYearStr);
            if (isNaN(birthYear) || birthYear < 1300 || birthYear > 1404) return showToast('سال تولد نامعتبر است', 'error');

            // Age Calculation (1404 based on prompt)
            const currentYear = 1404;
            const age = currentYear - birthYear;

            if (age < 4) return showToast('سن باید حداقل ۴ سال باشد', 'error');

            let ageGroup = '';
            // Mapping Logic to preserve existing keys:
            // Children (4-12) -> '7-11'
            // Teens (13-18) -> '12-17'
            // Adults (19+) -> '18+'
            if (age >= 4 && age <= 12) {
                ageGroup = '7-11';
            } else if (age >= 13 && age <= 18) {
                ageGroup = '12-17';
            } else {
                ageGroup = '18+';
            }

            register({ firstName: name, lastName: lname, fatherName: fatherName, nationalId: nid, password: pass, birthYear: birthYear, ageGroup: ageGroup });
        });

        document.getElementById('btnBackLogin').addEventListener('click', renderLogin);
    }

    // --- User Dashboard ---

    function renderUserDashboard(activeDay = null, view = 'home') {
        // Default logic for activeDay in weekly 3-day loop
        if (!activeDay) {
            // Find first unlocked day
            const unlockedIdx = state.config.daysLocked.findIndex(locked => !locked);
            activeDay = unlockedIdx !== -1 ? unlockedIdx + 1 : 1;
        }

        // Security check
        if (state.config.daysLocked[activeDay - 1]) {
            // If requested day is locked, find the first available unlocked day
            const unlockedIdx = state.config.daysLocked.findIndex(locked => !locked);
            activeDay = unlockedIdx !== -1 ? unlockedIdx + 1 : 1;
        }

        // Calculate Leaderboard (Top 3 of same age)
        const agePeers = state.users
            .filter(u => u.ageGroup === currentUser.ageGroup)
            .sort((a, b) => b.score - a.score)
            .slice(0, 3);

        // Generate 3 Days Buttons
        const dayLabels = ['روز اول', 'روز دوم', 'روز سوم'];
        const daysGrid = Array(3).fill(0).map((_, i) => {
            const dayNum = i + 1;
            const isLocked = state.config.daysLocked[i];
            const isActive = dayNum === activeDay && view === 'home';
            
            let classes = "h-14 w-full rounded-xl flex items-center justify-center font-bold transition relative border-2 ";
            if (isActive) classes += "bg-brand-gold text-brand-dark border-brand-gold shadow-lg transform scale-105 z-10 ";
            else if (isLocked) classes += "bg-gray-800 text-gray-500 border-gray-700 cursor-not-allowed opacity-60 ";
            else classes += "bg-brand-surface text-brand-teal border-brand-teal/30 hover:border-brand-teal hover:bg-brand-teal/10 cursor-pointer ";

            return `<button ${isLocked ? 'disabled' : `onclick="window.selectDay(${dayNum})"`} class="${classes}">
                <span class="text-lg">${dayLabels[i]}</span>
                ${isLocked ? '<i data-lucide="lock" class="w-4 h-4 absolute top-2 left-2 text-gray-500"></i>' : ''}
            </button>`;
        }).join('');

        let mainContent = '';

        if (view === 'support') {
            const myMessages = state.supportMessages
                .filter(m => m.userId === currentUser.id)
                .sort((a, b) => b.timestamp - a.timestamp);

            mainContent = `
                <div class="glass p-6 md:p-8 rounded-3xl min-h-[500px]">
                    <div class="flex justify-between items-center mb-6 border-b border-gray-700 pb-4">
                        <h2 class="text-2xl font-bold text-white flex items-center gap-2">
                            <i data-lucide="message-circle" class="w-6 h-6 text-brand-gold"></i>
                            پشتیبانی و ارتباط با مدیر
                        </h2>
                    </div>

                    <div class="flex flex-col h-[500px]">
                        <!-- Messages Area -->
                        <div class="flex-1 overflow-y-auto space-y-4 mb-4 pr-2 custom-scrollbar">
                            ${myMessages.length === 0 ? `
                                <div class="text-center py-12 text-gray-500">
                                    <i data-lucide="inbox" class="w-12 h-12 mx-auto mb-2 opacity-50"></i>
                                    <p>هنوز پیامی ارسال نکرده‌اید</p>
                                </div>
                            ` : myMessages.map(msg => `
                                <div class="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
                                    <div class="flex justify-between text-xs text-gray-500 mb-2">
                                        <span>شما</span>
                                        <span>${new Date(msg.timestamp).toLocaleDateString('fa-IR')}</span>
                                    </div>
                                    <p class="text-gray-200 text-sm mb-3 leading-relaxed">${msg.content}</p>
                                    
                                    ${msg.reply ? `
                                        <div class="bg-brand-teal/10 border-r-2 border-brand-teal p-3 rounded-lg mt-3">
                                            <div class="flex items-center gap-2 text-brand-teal text-xs font-bold mb-1">
                                                <i data-lucide="corner-down-left" class="w-3 h-3"></i>
                                                پاسخ مدیر
                                            </div>
                                            <p class="text-gray-300 text-sm">${msg.reply}</p>
                                        </div>
                                    ` : '<div class="text-xs text-yellow-500 mt-2 flex items-center gap-1"><i data-lucide="clock" class="w-3 h-3"></i> در انتظار پاسخ...</div>'}
                                </div>
                            `).join('')}
                        </div>

                        <!-- Input Area -->
                        <div class="bg-gray-900/50 p-4 rounded-xl border border-gray-700">
                            <textarea id="supportMsgInput" rows="2" class="w-full bg-brand-dark border border-gray-600 rounded-lg p-3 text-sm focus:border-brand-teal outline-none transition mb-3" placeholder="پیام خود را بنویسید..."></textarea>
                            <button onclick="window.sendSupportMessage()" class="w-full bg-brand-teal hover:bg-teal-600 text-white font-bold py-3 rounded-lg shadow-lg shadow-teal-500/20 transition flex items-center justify-center gap-2">
                                <i data-lucide="send" class="w-4 h-4"></i>
                                ارسال پیام
                            </button>
                        </div>
                    </div>
                </div>
            `;
        } else {
             // Filtering Logic: Match Day AND Age Group
            const dayQuestions = state.questions.filter(q => q.day === activeDay && q.ageGroup === currentUser.ageGroup);
            
            // Render Questions
            const questionsHtml = dayQuestions.length > 0 ? dayQuestions.map(q => {
                const userAnswer = state.answers.find(a => a.questionId === q.id && a.userId === currentUser.id);
                const isBomb = q.isBomb;
                const isDisabled = userAnswer || (isBomb && q.claimedBy);
                
                let statusBadge = '';
                if (userAnswer) {
                    if (userAnswer.status === 'pending') statusBadge = '<span class="text-yellow-400 text-xs bg-yellow-400/10 px-2 py-1 rounded">در انتظار بررسی</span>';
                    else if (userAnswer.status === 'approved') statusBadge = `<span class="text-green-400 text-xs bg-green-400/10 px-2 py-1 rounded">نمره: ${userAnswer.scoreAwarded} از ${q.points}</span>`;
                    else statusBadge = '<span class="text-red-400 text-xs bg-red-400/10 px-2 py-1 rounded">رد شده</span>';
                } else if (isBomb && q.claimedBy) {
                    statusBadge = '<span class="text-gray-400 text-xs bg-gray-700 px-2 py-1 rounded">پاسخ داده شد</span>';
                }

                // Custom Styled File Input
                const inputField = q.type === 'file' 
                    ? `<div class="relative group">
                        <input type="file" id="ans-${q.id}" class="hidden" onchange="window.handleFileSelect(this, 'lbl-${q.id}')" ${isDisabled ? 'disabled' : ''}>
                        <label for="ans-${q.id}" class="flex items-center justify-between bg-brand-surface border border-gray-600 rounded-lg p-3 cursor-pointer hover:border-brand-teal transition ${isDisabled ? 'opacity-50 cursor-not-allowed' : ''}">
                            <span id="lbl-${q.id}" class="text-gray-400 italic text-sm truncate ml-2 text-right">${userAnswer ? 'فایل قبلاً ارسال شده است' : 'هنوز فایلی انتخاب نشده...'}</span>
                            <div class="bg-brand-teal text-white text-xs px-4 py-2 rounded-md font-bold shadow-lg shadow-teal-500/20 group-hover:bg-teal-600 transition flex items-center gap-2">
                                <i data-lucide="upload-cloud" class="w-4 h-4"></i>
                                انتخاب فایل
                            </div>
                        </label>
                    </div>`
                    : `<textarea id="ans-${q.id}" rows="3" class="w-full bg-brand-dark border border-gray-700 rounded-lg p-3 focus:border-brand-teal outline-none transition" placeholder="پاسخ خود را بنویسید..." ${isDisabled ? 'disabled' : ''}>${userAnswer ? userAnswer.content : ''}</textarea>`;

                return `
                    <div class="glass-card p-5 rounded-2xl mb-6 ${isBomb ? 'border-brand-gold bomb-glow' : ''}">
                        <div class="flex flex-col sm:flex-row justify-between items-start mb-4 gap-2">
                            <h3 class="font-bold text-lg ${isBomb ? 'text-brand-gold' : 'text-white'} flex items-start gap-2 leading-relaxed">
                                ${isBomb ? '<i data-lucide="bomb" class="w-5 h-5 mt-1 shrink-0"></i>' : '<i data-lucide="help-circle" class="w-5 h-5 text-brand-teal mt-1 shrink-0"></i>'}
                                ${q.text}
                            </h3>
                            <span class="text-xs bg-gray-800 px-3 py-1 rounded-full text-brand-gold whitespace-nowrap border border-gray-700">${q.points} امتیاز</span>
                        </div>
                        <div class="mb-4">
                            ${inputField}
                        </div>
                        <div class="flex justify-between items-center mt-2">
                            ${statusBadge}
                            ${!isDisabled ? `
                                <button onclick="window.submitAnswer('${q.id}', '${q.type}')" class="bg-brand-teal hover:bg-teal-600 text-white px-6 py-2 rounded-lg text-sm font-bold shadow-lg shadow-teal-500/20 transition transform hover:-translate-y-0.5">
                                    ارسال پاسخ
                                </button>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('') : `
                <div class="flex flex-col items-center justify-center py-12 text-gray-500">
                    <i data-lucide="file-question" class="w-12 h-12 mb-4 opacity-50"></i>
                    <p>سوالی برای این روز و گروه سنی شما (${getAgeLabel(currentUser.ageGroup)}) ثبت نشده است.</p>
                </div>
            `;

            mainContent = `
                <div class="glass p-6 md:p-8 rounded-3xl min-h-[500px] relative">
                    <!-- Background Decor -->
                    <div class="absolute top-0 right-0 p-6 opacity-5">
                        <i data-lucide="book-open" class="w-32 h-32"></i>
                    </div>

                    <div class="flex justify-between items-center mb-8 border-b border-gray-700 pb-4">
                        <div>
                            <h2 class="text-2xl font-bold text-white">سوالات ${dayLabels[activeDay - 1]}</h2>
                            <p class="text-gray-400 text-sm mt-1">ویژه گروه سنی ${getAgeLabel(currentUser.ageGroup)}</p>
                        </div>
                        <div class="bg-brand-surface px-4 py-2 rounded-full border border-gray-700">
                            <span class="text-xs text-gray-400">تعداد سوال:</span>
                            <span class="text-brand-gold font-bold ml-1">${dayQuestions.length}</span>
                        </div>
                    </div>

                    <div id="questions-container" class="space-y-6">
                        ${questionsHtml}
                    </div>
                </div>
            `;
        }

        app.innerHTML = `
            <div class="w-full max-w-6xl fade-in pb-10">
                <!-- Header -->
                <div class="glass p-6 rounded-3xl mb-8 flex flex-col md:flex-row justify-between items-center gap-6 relative overflow-hidden">
                    <div class="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-brand-teal via-brand-gold to-brand-teal opacity-50"></div>
                    
                    <div class="flex items-center gap-4 z-10">
                        <div class="w-14 h-14 bg-gradient-to-br from-brand-gold to-yellow-600 rounded-2xl flex items-center justify-center text-brand-dark font-bold text-2xl shadow-lg shadow-yellow-500/20">
                            ${currentUser.firstName[0]}
                        </div>
                        <div>
                            <h2 class="font-bold text-xl text-white">${currentUser.firstName} ${currentUser.lastName}</h2>
                            <div class="flex gap-2 mt-1">
                                <span class="text-xs text-brand-dark bg-brand-gold px-2 py-0.5 rounded font-bold">امتیاز: ${currentUser.score}</span>
                                <span class="text-xs text-gray-300 bg-gray-800 px-2 py-0.5 rounded border border-gray-700">${getAgeLabel(currentUser.ageGroup)}</span>
                            </div>
                        </div>
                    </div>
                    
                    <div class="text-center z-10">
                        <h1 class="text-2xl md:text-3xl font-extrabold text-brand-teal drop-shadow-sm mb-1">${state.config.headerTitle}</h1>
                        <p class="text-gray-400 text-sm">مسابقات هفتگی خانواده</p>
                    </div>
                    
                    <button onclick="window.logout()" class="text-red-400 hover:text-red-300 text-sm flex items-center gap-2 bg-red-500/10 px-4 py-2 rounded-lg border border-red-500/20 transition hover:bg-red-500/20 z-10">
                        <i data-lucide="log-out" class="w-4 h-4"></i> خروج
                    </button>
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <!-- Sidebar -->
                    <div class="lg:col-span-3 space-y-6">
                         <!-- Day Selector (Vertical on desktop usually, but using Grid) -->
                        <div class="glass p-5 rounded-2xl">
                            <h3 class="font-bold text-gray-300 mb-4 text-sm px-2">روزهای هفته</h3>
                            <div class="flex flex-col gap-3">
                                ${daysGrid}
                            </div>
                        </div>
                        
                        <!-- Support Button -->
                        <button onclick="window.renderUserDashboard(null, 'support')" class="w-full glass p-4 rounded-xl flex items-center justify-between text-brand-gold border-brand-gold/30 hover:bg-brand-gold/10 transition group">
                            <span class="font-bold text-sm">پشتیبانی</span>
                            <i data-lucide="headset" class="w-5 h-5 group-hover:scale-110 transition"></i>
                        </button>

                        <!-- Moral Note -->
                        <div class="glass p-5 rounded-2xl border-r-4 border-brand-teal">
                            <h3 class="font-bold text-brand-gold mb-2 flex items-center gap-2 text-sm">
                                <i data-lucide="quote" class="w-3 h-3"></i> کلام نور
                            </h3>
                            <p class="text-gray-300 text-sm leading-relaxed text-justify font-light">
                                ${state.config.moralNote}
                            </p>
                        </div>

                        <!-- Leaderboard -->
                        <div class="glass p-5 rounded-2xl">
                            <h3 class="font-bold text-white mb-4 flex items-center gap-2 text-sm border-b border-gray-700 pb-2">
                                <i data-lucide="trophy" class="w-4 h-4 text-brand-gold"></i> برترین‌های گروه شما
                            </h3>
                            <div class="space-y-3">
                                ${agePeers.length > 0 ? agePeers.map((u, idx) => `
                                    <div class="flex items-center justify-between p-2 rounded-lg ${u.id === currentUser.id ? 'bg-brand-teal/20 border border-brand-teal/30' : 'bg-gray-800/50'}">
                                        <div class="flex items-center gap-3">
                                            <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${idx === 0 ? 'bg-brand-gold text-brand-dark' : 'bg-gray-700 text-gray-400'}">${idx + 1}</span>
                                            <span class="text-sm ${u.id === currentUser.id ? 'text-white font-bold' : 'text-gray-300'} truncate max-w-[80px]">${u.firstName}</span>
                                        </div>
                                        <span class="font-bold text-brand-teal text-sm">${u.score}</span>
                                    </div>
                                `).join('') : '<p class="text-gray-500 text-xs text-center py-2">هنوز امتیازی ثبت نشده است</p>'}
                            </div>
                        </div>
                    </div>

                    <!-- Main Content -->
                    <div class="lg:col-span-9">
                        ${mainContent}
                    </div>
                </div>
            </div>
        `;
        lucide.createIcons();
        
        window.selectDay = (day) => renderUserDashboard(day);
        
        window.submitAnswer = async (qId, type) => {
            const question = state.questions.find(q => q.id === qId);
            
            if (question.isBomb && question.claimedBy) {
                showToast('مهلت پاسخگویی به این سوال تمام شده است', 'error');
                renderUserDashboard(activeDay);
                return;
            }

            let content = '';
            if (type === 'file') {
                const fileInput = document.getElementById(`ans-${qId}`);
                if (fileInput.files.length === 0) return showToast('لطفا فایلی انتخاب کنید', 'warning');
                const file = fileInput.files[0];
                
                // File Size Limit: 5MB (5 * 1024 * 1024 bytes)
                if (file.size > 5 * 1024 * 1024) {
                    return showToast('حجم فایل نباید بیشتر از ۵ مگابایت باشد', 'error');
                }

                try {
                    // Convert to Base64
                    const base64 = await new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.readAsDataURL(file);
                        reader.onload = () => resolve(reader.result);
                        reader.onerror = error => reject(error);
                    });
                    
                    // Store as JSON string { name: filename, data: base64 }
                    content = JSON.stringify({ name: file.name, data: base64 });
                } catch (e) {
                    console.error(e);
                    return showToast('خطا در پردازش فایل', 'error');
                }
            } else {
                content = document.getElementById(`ans-${qId}`).value.trim();
                if (!content) return showToast('لطفا پاسخ را بنویسید', 'warning');
            }

            const answer = {
                id: generateId(),
                userId: currentUser.id,
                questionId: qId,
                day: activeDay,
                content: content,
                status: 'pending',
                scoreAwarded: 0,
                timestamp: Date.now()
            };

            state.answers.push(answer);
            saveState();
            showToast('پاسخ شما ثبت شد', 'success');
            renderUserDashboard(activeDay);
        };
        
        window.renderUserDashboard = renderUserDashboard;
        
        window.sendSupportMessage = () => {
            const txt = document.getElementById('supportMsgInput').value.trim();
            if(!txt) return showToast('متن پیام خالی است', 'warning');
            
            state.supportMessages.push({
                id: generateId(),
                userId: currentUser.id,
                content: txt,
                reply: null,
                timestamp: Date.now()
            });
            saveState();
            showToast('پیام ارسال شد', 'success');
            renderUserDashboard(null, 'support');
        };

        window.logout = () => { currentUser = null; renderLogin(); };
    }

    function getAgeLabel(val) {
        if(val === '7-11') return 'کودکان';
        if(val === '12-17') return 'نوجوانان';
        return 'بزرگسالان';
    }

    // --- Admin Dashboard (Super Admin & Judge) ---

    function renderAdminDashboard(view = 'questions') {
        const isSuperAdmin = currentUser.role === 'superadmin';
        const isJudge = currentUser.role === 'judge';

        // Security: Restrict Judge to only 'answers' view
        if (isJudge && view !== 'answers') {
            view = 'answers';
        }

        let menuItems = '';

        if (isSuperAdmin) {
             menuItems += `
             <button onclick="window.setAdminView('questions')" class="w-full text-right px-4 py-3 rounded-lg flex items-center gap-3 ${view === 'questions' ? 'bg-brand-teal text-white shadow-lg shadow-teal-500/20' : 'hover:bg-gray-800 text-gray-400'} transition">
                <i data-lucide="list-plus" class="w-4 h-4"></i> مدیریت سوالات
            </button>`;
        }

        // Both roles see this
        menuItems += `
             <button onclick="window.setAdminView('answers')" class="w-full text-right px-4 py-3 rounded-lg flex items-center gap-3 ${view === 'answers' ? 'bg-brand-teal text-white shadow-lg shadow-teal-500/20' : 'hover:bg-gray-800 text-gray-400'} transition">
                <i data-lucide="check-square" class="w-4 h-4"></i> بررسی پاسخ‌ها
            </button>
        `;

        // Super Admin specific menu items
        if (isSuperAdmin) {
            menuItems += `
                <button onclick="window.setAdminView('judges')" class="w-full text-right px-4 py-3 rounded-lg flex items-center gap-3 ${view === 'judges' ? 'bg-brand-teal text-white shadow-lg shadow-teal-500/20' : 'hover:bg-gray-800 text-gray-400'} transition">
                    <i data-lucide="gavel" class="w-4 h-4"></i> مدیریت داوران
                </button>
                <button onclick="window.setAdminView('messages')" class="w-full text-right px-4 py-3 rounded-lg flex items-center gap-3 ${view === 'messages' ? 'bg-brand-teal text-white shadow-lg shadow-teal-500/20' : 'hover:bg-gray-800 text-gray-400'} transition">
                    <i data-lucide="message-square" class="w-4 h-4"></i> پیام‌های پشتیبانی
                    ${state.supportMessages.filter(m => !m.reply).length > 0 ? `<span class="bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full mr-auto">${state.supportMessages.filter(m => !m.reply).length}</span>` : ''}
                </button>
                <button onclick="window.setAdminView('days')" class="w-full text-right px-4 py-3 rounded-lg flex items-center gap-3 ${view === 'days' ? 'bg-brand-teal text-white shadow-lg shadow-teal-500/20' : 'hover:bg-gray-800 text-gray-400'} transition">
                    <i data-lucide="calendar-clock" class="w-4 h-4"></i> مدیریت روزها
                </button>
                <button onclick="window.setAdminView('settings')" class="w-full text-right px-4 py-3 rounded-lg flex items-center gap-3 ${view === 'settings' ? 'bg-brand-teal text-white shadow-lg shadow-teal-500/20' : 'hover:bg-gray-800 text-gray-400'} transition">
                    <i data-lucide="users" class="w-4 h-4"></i> کاربران و تنظیمات
                </button>
            `;
        }

        app.innerHTML = `
            <div class="w-full max-w-6xl fade-in pb-10">
                <div class="glass p-4 rounded-xl mb-6 flex justify-between items-center">
                    <div class="flex items-center gap-3">
                        <div class="bg-brand-teal p-2 rounded-lg text-brand-dark">
                            <i data-lucide="settings" class="w-6 h-6"></i>
                        </div>
                        <div>
                            <h1 class="text-xl font-bold text-white">پنل مدیریت ${isJudge ? `(${getAgeLabel(currentUser.assignedAgeGroup)})` : '(کل)'}</h1>
                            <span class="text-xs text-gray-400">${currentUser.firstName} ${currentUser.lastName}</span>
                        </div>
                    </div>
                    <button onclick="window.logout()" class="bg-red-500/10 hover:bg-red-500/20 text-red-400 px-4 py-2 rounded-lg text-sm transition border border-red-500/20">خروج از سیستم</button>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
                    <!-- Admin Sidebar -->
                    <div class="glass p-4 rounded-xl space-y-2 h-fit">
                       ${menuItems}
                    </div>

                    <!-- Admin Content -->
                    <div class="md:col-span-3 glass p-6 rounded-xl min-h-[600px]">
                        ${getAdminContent(view)}
                    </div>
                </div>
            </div>
        `;
        lucide.createIcons();

        window.logout = () => { currentUser = null; renderLogin(); };
        window.setAdminView = (v) => renderAdminDashboard(v);
        
        window.setAdminQFilter = (val) => {
            adminQFilter = val;
            renderAdminDashboard('questions');
        };

        window.toggleDayLock = (idx) => {
            if(currentUser.role !== 'superadmin') return showToast('دسترسی غیرمجاز', 'error');
            state.config.daysLocked[idx] = !state.config.daysLocked[idx];
            saveState();
            renderAdminDashboard('days');
        };

        window.clearWeekAnswers = () => {
            if(currentUser.role !== 'superadmin') return showToast('دسترسی غیرمجاز', 'error');
            if(!confirm('آیا مطمئن هستید؟ تمام پاسخ‌های کاربران حذف خواهد شد و مسابقه برای هفته جدید آماده می‌شود.')) return;
            state.answers = [];
            state.questions.forEach(q => q.claimedBy = null); // Reset bomb claims
            saveState();
            showToast('تمام پاسخ‌ها حذف شدند. هفته جدید آغاز شد.', 'success');
            renderAdminDashboard('days');
        };

        window.deleteAllQuestions = () => {
            if(currentUser.role !== 'superadmin') return showToast('دسترسی غیرمجاز', 'error');
            if(!confirm('هشدار: تمام سوالات از سیستم پاک خواهند شد. آیا ادامه می‌دهید؟')) return;
            state.questions = [];
            state.answers = []; 
            saveState();
            showToast('تمام سوالات و پاسخ‌ها حذف شدند.', 'success');
            renderAdminDashboard('questions');
        };

        window.replySupportMessage = (msgId) => {
             const replyTxt = document.getElementById(`reply-${msgId}`).value.trim();
             if(!replyTxt) return showToast('متن پاسخ خالی است', 'warning');
             
             const msgIndex = state.supportMessages.findIndex(m => m.id === msgId);
             if(msgIndex !== -1) {
                 state.supportMessages[msgIndex].reply = replyTxt;
                 state.supportMessages[msgIndex].replyTimestamp = Date.now();
                 saveState();
                 showToast('پاسخ ارسال شد', 'success');
                 renderAdminDashboard('messages');
             }
        };
    }

    function getAdminContent(view) {
        const isJudge = currentUser.role === 'judge';
        const isSuperAdmin = currentUser.role === 'superadmin';

        if (view === 'questions') {
            if (!isSuperAdmin) return '<p class="text-red-500">دسترسی غیرمجاز</p>';

            const allQuestions = state.questions.sort((a,b) => a.day - b.day);
            const filteredQuestions = adminQFilter === 'all' 
                    ? allQuestions 
                    : allQuestions.filter(q => q.ageGroup === adminQFilter);

            return `
                <div class="flex justify-between items-center mb-6 border-b border-gray-700 pb-4">
                    <h2 class="text-xl font-bold flex items-center gap-2">
                        <i data-lucide="file-question" class="w-5 h-5 text-brand-gold"></i>
                        لیست سوالات هفته
                    </h2>
                    
                    <div class="flex items-center gap-2 bg-gray-800 p-1 rounded-lg">
                        <span class="text-xs text-gray-400 px-2">فیلتر سن:</span>
                        <select onchange="window.setAdminQFilter(this.value)" class="bg-gray-700 border-none rounded text-xs p-1.5 focus:ring-0 text-white">
                            <option value="all" ${adminQFilter === 'all' ? 'selected' : ''}>نمایش همه</option>
                            <option value="7-11" ${adminQFilter === '7-11' ? 'selected' : ''}>کودکان</option>
                            <option value="12-17" ${adminQFilter === '12-17' ? 'selected' : ''}>نوجوانان</option>
                            <option value="18+" ${adminQFilter === '18+' ? 'selected' : ''}>بزرگسالان</option>
                        </select>
                    </div>
                </div>

                <div class="mb-8 bg-gray-800/40 p-5 rounded-2xl border border-gray-700/50">
                    <h3 class="font-bold text-sm mb-4 text-brand-teal flex items-center gap-2">
                        <i data-lucide="plus-circle" class="w-4 h-4"></i> افزودن سوال جدید
                    </h3>
                    <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 mb-3">
                        <div class="sm:col-span-2">
                            <select id="newQDay" class="w-full bg-brand-dark border border-gray-600 rounded-lg p-2.5 text-sm focus:border-brand-teal">
                                <option value="1">روز اول</option>
                                <option value="2">روز دوم</option>
                                <option value="3">روز سوم</option>
                            </select>
                        </div>
                        
                        <div class="sm:col-span-3">
                            <select id="newQAge" class="w-full bg-brand-dark border border-gray-600 rounded-lg p-2.5 text-sm focus:border-brand-teal">
                                <option value="7-11">کودکان (۷-۱۱)</option>
                                <option value="12-17">نوجوانان (۱۲-۱۷)</option>
                                <option value="18+">بزرگسالان (۱۸+)</option>
                            </select>
                        </div>
                        
                        <div class="sm:col-span-3">
                            <select id="newQType" class="w-full bg-brand-dark border border-gray-600 rounded-lg p-2.5 text-sm focus:border-brand-teal">
                                <option value="text">تشریحی / کوتاه</option>
                                <option value="file">آپلود فایل</option>
                            </select>
                        </div>

                        <div class="sm:col-span-2">
                            <input type="number" id="newQPoints" placeholder="امتیاز" class="w-full bg-brand-dark border border-gray-600 rounded-lg p-2.5 text-sm focus:border-brand-teal">
                        </div>
                        
                        <div class="sm:col-span-2 flex items-center justify-center bg-brand-dark border border-gray-600 rounded-lg">
                            <label class="flex items-center gap-2 text-xs cursor-pointer select-none p-2 text-gray-300 hover:text-white">
                                <input type="checkbox" id="newQBomb" class="w-4 h-4 rounded text-brand-teal focus:ring-0 bg-gray-700 border-gray-600">
                                سوال بمب
                            </label>
                        </div>
                    </div>
                    <div class="flex gap-3">
                        <input type="text" id="newQText" placeholder="متن سوال را اینجا بنویسید..." class="grow bg-brand-dark border border-gray-600 rounded-lg p-2.5 text-sm focus:border-brand-teal">
                        <button onclick="window.addQuestion()" class="bg-brand-teal hover:bg-teal-600 text-white px-6 py-2 rounded-lg text-sm font-bold shadow-lg transition">افزودن</button>
                    </div>
                </div>
                
                <div class="space-y-3">
                    <div class="flex justify-between items-center mb-2 px-2">
                        <span class="text-xs text-gray-500">لیست سوالات موجود (${filteredQuestions.length})</span>
                        <button onclick="window.deleteAllQuestions()" class="text-xs text-red-400 hover:text-red-300">حذف همه سوالات</button>
                    </div>
                    ${filteredQuestions.length === 0 ? `
                        <div class="text-center py-12 border-2 border-dashed border-gray-700 rounded-xl">
                            <p class="text-gray-500">هیچ سوالی یافت نشد</p>
                        </div>
                    ` : filteredQuestions.map(q => {
                        const ageLabel = getAgeLabel(q.ageGroup);
                        return `
                        <div class="bg-gray-800/40 p-4 rounded-xl flex flex-col sm:flex-row justify-between items-center gap-4 border border-gray-700 hover:border-brand-teal/50 transition">
                            <div class="flex items-center gap-4 w-full">
                                <div class="flex flex-col items-center justify-center bg-gray-800 w-12 h-12 rounded-lg border border-gray-700 shrink-0">
                                    <span class="text-xs text-gray-400">روز</span>
                                    <span class="font-bold text-brand-gold text-lg leading-none">${q.day}</span>
                                </div>
                                <div class="flex flex-col gap-1 w-full">
                                    <div class="flex items-center gap-2">
                                        <span class="text-[10px] bg-brand-teal/10 text-brand-teal border border-brand-teal/20 px-2 py-0.5 rounded">${ageLabel}</span>
                                        ${q.isBomb ? '<span class="text-[10px] bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-0.5 rounded flex items-center gap-1"><i data-lucide="bomb" class="w-3 h-3"></i> بمب</span>' : ''}
                                        <span class="text-[10px] bg-gray-700 text-gray-300 px-2 py-0.5 rounded">${q.points} امتیاز</span>
                                    </div>
                                    <p class="text-sm text-gray-200">${q.text}</p>
                                </div>
                            </div>
                            <button onclick="window.deleteQuestion('${q.id}')" class="text-red-400 hover:text-red-300 bg-red-500/10 p-2 rounded-lg transition hover:bg-red-500/20 shrink-0"><i data-lucide="trash-2" class="w-5 h-5"></i></button>
                        </div>
                        `;
                    }).join('')}
                </div>
            `;
        }
        
        if (view === 'judges') {
            if (!isSuperAdmin) return '<p class="text-red-500">دسترسی غیرمجاز</p>';
            
            return `
                 <h2 class="text-xl font-bold mb-6 border-b border-gray-700 pb-4 flex items-center gap-2">
                    <i data-lucide="gavel" class="w-5 h-5 text-brand-gold"></i>
                    مدیریت داوران
                </h2>

                <div class="mb-8 bg-gray-800/40 p-5 rounded-2xl border border-gray-700/50">
                    <h3 class="font-bold text-sm mb-4 text-brand-teal flex items-center gap-2">
                        <i data-lucide="user-plus" class="w-4 h-4"></i> تعریف داور جدید
                    </h3>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <input type="text" id="judgeName" placeholder="نام و نام خانوادگی داور" class="bg-brand-dark border border-gray-600 rounded-lg p-3 text-sm focus:border-brand-teal">
                        <input type="text" id="judgeNID" placeholder="کد ملی (نام کاربری)" class="bg-brand-dark border border-gray-600 rounded-lg p-3 text-sm focus:border-brand-teal">
                        <input type="text" id="judgePass" placeholder="رمز عبور" class="bg-brand-dark border border-gray-600 rounded-lg p-3 text-sm focus:border-brand-teal">
                        <select id="judgeGroup" class="bg-brand-dark border border-gray-600 rounded-lg p-3 text-sm focus:border-brand-teal">
                             <option value="7-11">گروه کودکان (۷-۱۱)</option>
                             <option value="12-17">گروه نوجوانان (۱۲-۱۷)</option>
                             <option value="18+">گروه بزرگسالان (۱۸+)</option>
                        </select>
                    </div>
                    <button onclick="window.addJudge()" class="mt-4 w-full sm:w-auto bg-brand-teal hover:bg-teal-600 text-white px-6 py-2 rounded-lg text-sm font-bold shadow-lg transition">ثبت داور</button>
                </div>

                <div class="space-y-3">
                    <h3 class="text-sm text-gray-400 mb-2">لیست داوران فعال (${state.judges.length})</h3>
                    ${state.judges.length === 0 ? '<p class="text-gray-500 text-center py-4">داوری تعریف نشده است</p>' : state.judges.map(j => `
                        <div class="bg-gray-800/40 p-4 rounded-xl flex justify-between items-center border border-gray-700">
                            <div class="flex items-center gap-4">
                                <div class="w-10 h-10 bg-brand-gold rounded-full flex items-center justify-center text-brand-dark font-bold">
                                    <i data-lucide="gavel" class="w-5 h-5"></i>
                                </div>
                                <div>
                                    <h4 class="font-bold text-white">${j.name}</h4>
                                    <div class="flex gap-2 text-xs text-gray-400 mt-1">
                                        <span>کد ملی: ${j.nationalId}</span>
                                        <span class="text-brand-teal bg-brand-teal/10 px-2 rounded">گروه: ${getAgeLabel(j.assignedAgeGroup)}</span>
                                    </div>
                                </div>
                            </div>
                            <button onclick="window.deleteJudge('${j.id}')" class="text-red-400 hover:text-red-300 bg-red-500/10 p-2 rounded-lg transition hover:bg-red-500/20"><i data-lucide="trash-2" class="w-5 h-5"></i></button>
                        </div>
                    `).join('')}
                </div>
            `;
        }
        
        if (view === 'days') {
             if (!isSuperAdmin) return '<p class="text-red-500">دسترسی غیرمجاز</p>';
            const dayLabels = ['روز اول', 'روز دوم', 'روز سوم'];
            return `
                <h2 class="text-xl font-bold mb-6 border-b border-gray-700 pb-4">مدیریت وضعیت روزها</h2>
                
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-12">
                    ${state.config.daysLocked.map((isLocked, idx) => `
                        <button onclick="window.toggleDayLock(${idx})" class="group relative p-8 rounded-2xl flex flex-col items-center gap-4 transition overflow-hidden ${isLocked ? 'bg-gray-800 border-2 border-gray-700' : 'bg-brand-teal/10 border-2 border-brand-teal'}">
                            <span class="font-bold text-xl ${isLocked ? 'text-gray-500' : 'text-brand-teal'}">${dayLabels[idx]}</span>
                            <div class="p-4 rounded-full ${isLocked ? 'bg-gray-900 text-red-500' : 'bg-brand-teal text-white shadow-lg shadow-teal-500/30'} transition-all group-hover:scale-110">
                                ${isLocked ? '<i data-lucide="lock" class="w-8 h-8"></i>' : '<i data-lucide="unlock" class="w-8 h-8"></i>'}
                            </div>
                            <span class="text-sm ${isLocked ? 'text-red-400' : 'text-brand-teal font-bold'}">${isLocked ? 'بسته است' : 'باز است'}</span>
                        </button>
                    `).join('')}
                </div>

                <div class="bg-red-900/10 border border-red-900/30 rounded-2xl p-6">
                    <h3 class="font-bold text-red-400 mb-4 flex items-center gap-2">
                        <i data-lucide="alert-triangle" class="w-5 h-5"></i>
                        عملیات پایان هفته
                    </h3>
                    <p class="text-gray-400 text-sm mb-6">
                        با استفاده از دکمه زیر، تمام پاسخ‌های کاربران پاک می‌شود تا مسابقه برای هفته جدید آماده شود. امتیازات کاربران باقی می‌ماند.
                    </p>
                    <button onclick="window.clearWeekAnswers()" class="bg-red-600 hover:bg-red-700 text-white px-6 py-3 rounded-xl font-bold shadow-lg transition flex items-center gap-2">
                        <i data-lucide="refresh-ccw" class="w-5 h-5"></i>
                        حذف پاسخ‌ها و شروع هفته جدید
                    </button>
                </div>
            `;
        }

        if (view === 'answers') {
            // Filter answers: If Judge, only show answers for questions in their group
            let pendingAnswers = state.answers.filter(a => a.status === 'pending');
            
            if (isJudge) {
                // Get IDs of questions belonging to this judge's group
                const groupQuestionIds = state.questions
                    .filter(q => q.ageGroup === currentUser.assignedAgeGroup)
                    .map(q => q.id);
                
                pendingAnswers = pendingAnswers.filter(a => groupQuestionIds.includes(a.questionId));
            }

            return `
                <h2 class="text-xl font-bold mb-6 border-b border-gray-700 pb-4 flex justify-between items-center">
                    <span>پاسخ‌های در انتظار بررسی</span>
                    <span class="text-sm bg-brand-teal text-white px-3 py-1 rounded-full shadow-lg shadow-teal-500/20">${pendingAnswers.length} مورد</span>
                </h2>
                <div class="space-y-4">
                    ${pendingAnswers.length === 0 ? `
                        <div class="flex flex-col items-center justify-center py-12">
                            <i data-lucide="check-circle" class="w-16 h-16 text-green-500/20 mb-4"></i>
                            <p class="text-gray-500">همه پاسخ‌ها بررسی شده‌اند</p>
                        </div>
                    ` : pendingAnswers.map(a => {
                        const user = state.users.find(u => u.id === a.userId);
                        const question = state.questions.find(q => q.id === a.questionId);
                        if (!user || !question) return '';
                        
                        let contentDisplay = a.content;
                        if (question.type === 'file') {
                            try {
                                const fileData = JSON.parse(a.content);
                                const isImage = fileData.data.startsWith('data:image');
                                contentDisplay = `
                                    <div class="flex flex-col gap-3">
                                        <div class="flex items-center gap-2 text-xs text-gray-400 mb-1">
                                            <i data-lucide="paperclip" class="w-3 h-3"></i>
                                            <span>${fileData.name}</span>
                                        </div>
                                        ${isImage ? `<img src="${fileData.data}" class="w-32 h-32 object-cover rounded-lg border border-gray-600 hover:scale-105 transition duration-300">` : ''}
                                        <a href="${fileData.data}" download="${fileData.name}" class="bg-brand-teal/20 text-brand-teal border border-brand-teal/50 px-4 py-2 rounded-lg text-sm font-bold hover:bg-brand-teal hover:text-white transition flex items-center justify-center gap-2 w-fit">
                                            <i data-lucide="download" class="w-4 h-4"></i>
                                            مشاهده / دانلود فایل
                                        </a>
                                    </div>
                                `;
                            } catch (e) {
                                contentDisplay = `<span class="text-red-400 text-xs">خطا در نمایش فایل</span>`;
                            }
                        }

                        return `
                            <div class="bg-gray-800/60 p-5 rounded-xl border border-gray-700 hover:border-gray-600 transition">
                                <div class="flex justify-between items-start mb-4">
                                    <div class="flex items-center gap-3">
                                        <div class="w-10 h-10 rounded-lg bg-gray-700 flex items-center justify-center font-bold text-gray-300">
                                            ${user.firstName[0]}
                                        </div>
                                        <div>
                                            <p class="font-bold text-white text-sm">${user.firstName} ${user.lastName}</p>
                                            <span class="text-xs text-brand-teal bg-brand-teal/10 px-2 py-0.5 rounded mt-1 inline-block">${getAgeLabel(user.ageGroup)}</span>
                                        </div>
                                    </div>
                                    <div class="text-right">
                                        <span class="text-xs text-gray-500 block">روز ${a.day}</span>
                                        <span class="text-xs text-brand-gold font-bold">${question.points} امتیاز</span>
                                    </div>
                                </div>
                                
                                <div class="mb-4">
                                    <p class="text-xs text-gray-400 mb-1">سوال:</p>
                                    <p class="text-sm text-gray-200 bg-gray-900/50 p-2 rounded border border-gray-700/50">${question.text}</p>
                                </div>

                                <div class="bg-brand-surface p-3 rounded-lg text-sm text-gray-300 mb-4 border border-gray-700 border-r-4 border-r-brand-teal overflow-hidden">
                                    ${contentDisplay}
                                </div>

                                <div class="flex flex-wrap gap-3 justify-end border-t border-gray-700/50 pt-3 items-center">
                                    <button onclick="window.gradeAnswer('${a.id}', 'reject')" class="px-4 py-2 text-sm text-red-300 hover:bg-red-500/20 rounded-lg border border-red-500/20 transition">رد کردن</button>
                                    
                                    <div class="flex items-center gap-2 bg-gray-900/50 p-1.5 rounded-lg border border-gray-700">
                                        <span class="text-xs text-gray-400">نمره (max: ${question.points}):</span>
                                        <input type="number" id="score-${a.id}" value="${question.points}" max="${question.points}" min="0" class="w-16 bg-brand-dark border border-gray-600 rounded p-1 text-center text-sm focus:border-brand-teal text-white outline-none">
                                        <button onclick="window.gradeAnswer('${a.id}', 'approve')" class="px-4 py-1.5 text-sm bg-brand-teal hover:bg-teal-600 text-white rounded-lg font-bold shadow-lg shadow-teal-500/20 transition">ثبت امتیاز</button>
                                    </div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        }

        if (view === 'settings') {
             if (!isSuperAdmin) return '<p class="text-red-500">دسترسی غیرمجاز</p>';
            const usersList = state.users.sort((a,b) => b.score - a.score);
            return `
                <h2 class="text-xl font-bold mb-6 border-b border-gray-700 pb-4">تنظیمات سیستم</h2>
                <div class="bg-gray-800/40 p-6 rounded-2xl mb-8 space-y-5 border border-gray-700">
                    <div>
                        <label class="block text-sm text-gray-400 mb-2">تیتر اصلی (بالای صفحه)</label>
                        <input type="text" id="confHeader" value="${state.config.headerTitle}" class="w-full bg-brand-dark border border-gray-600 rounded-lg p-3 text-sm focus:border-brand-teal transition">
                    </div>
                    <div>
                        <label class="block text-sm text-gray-400 mb-2">پیام هفته / نکته اخلاقی</label>
                        <textarea id="confMoral" rows="3" class="w-full bg-brand-dark border border-gray-600 rounded-lg p-3 text-sm focus:border-brand-teal transition">${state.config.moralNote}</textarea>
                    </div>
                    <div class="text-left">
                        <button onclick="window.saveConfig()" class="bg-brand-gold hover:bg-yellow-400 text-brand-dark font-bold px-6 py-2 rounded-lg text-sm transition shadow-lg">ذخیره تغییرات</button>
                    </div>
                </div>

                <div class="flex justify-between items-center mb-4">
                    <h2 class="text-xl font-bold">مدیریت کاربران</h2>
                    <span class="text-sm bg-gray-800 px-3 py-1 rounded-full text-gray-400">تعداد: ${usersList.length}</span>
                </div>
                <div class="overflow-hidden rounded-2xl border border-gray-700">
                    <table class="w-full text-sm text-right">
                        <thead class="bg-gray-800 text-gray-400 font-normal">
                            <tr>
                                <th class="p-4 font-normal">نام کاربر</th>
                                <th class="p-4 font-normal">نام پدر</th>
                                <th class="p-4 font-normal">کد ملی</th>
                                <th class="p-4 font-normal">رده سنی</th>
                                <th class="p-4 font-normal">امتیاز کل</th>
                                <th class="p-4 font-normal text-left">عملیات</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-gray-700 bg-gray-800/20">
                            ${usersList.map(u => `
                                <tr class="hover:bg-gray-700/30 transition">
                                    <td class="p-4 font-bold text-white">${u.firstName} ${u.lastName}</td>
                                    <td class="p-4 text-gray-300">${u.fatherName || '-'}</td>
                                    <td class="p-4 font-mono text-gray-400">${u.nationalId}</td>
                                    <td class="p-4 text-brand-teal">${getAgeLabel(u.ageGroup)}</td>
                                    <td class="p-4 font-bold text-brand-gold text-lg">${u.score}</td>
                                    <td class="p-4 text-left">
                                        <button onclick="window.adjustScore('${u.id}')" class="text-blue-400 hover:text-blue-300 ml-3 transition" title="ویرایش امتیاز"><i data-lucide="edit-3" class="w-4 h-4"></i></button>
                                        <button onclick="window.deleteUser('${u.id}')" class="text-red-400 hover:text-red-300 transition" title="حذف کاربر"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        }

        if (view === 'messages') {
            if (!isSuperAdmin) return '<p class="text-red-500">دسترسی غیرمجاز</p>';
            
            // Sort: Pending replies first, then by date
            const sortedMessages = state.supportMessages.sort((a, b) => {
                if (a.reply === null && b.reply !== null) return -1;
                if (a.reply !== null && b.reply === null) return 1;
                return b.timestamp - a.timestamp;
            });

            return `
                <h2 class="text-xl font-bold mb-6 border-b border-gray-700 pb-4">پیام‌های پشتیبانی</h2>
                <div class="space-y-4">
                    ${sortedMessages.length === 0 ? '<div class="text-center text-gray-500 py-10">پیامی یافت نشد</div>' : sortedMessages.map(msg => {
                        const user = state.users.find(u => u.id === msg.userId);
                        return `
                        <div class="bg-gray-800/40 p-4 rounded-xl border ${msg.reply ? 'border-gray-700' : 'border-brand-teal/50'}">
                            <div class="flex justify-between items-start mb-2">
                                <div class="flex items-center gap-2">
                                    <span class="font-bold text-white text-sm">${user ? user.firstName + ' ' + user.lastName : 'کاربر حذف شده'}</span>
                                    <span class="text-xs text-gray-400 bg-gray-900 px-2 py-0.5 rounded">${new Date(msg.timestamp).toLocaleDateString('fa-IR')}</span>
                                </div>
                                ${!msg.reply ? '<span class="text-[10px] text-brand-dark bg-brand-gold px-2 py-0.5 rounded font-bold">جدید</span>' : '<span class="text-[10px] text-green-400 bg-green-400/10 px-2 py-0.5 rounded">پاسخ داده شد</span>'}
                            </div>
                            <p class="text-gray-200 text-sm mb-4 bg-gray-900/30 p-3 rounded-lg">${msg.content}</p>

                            ${msg.reply ? `
                                <div class="bg-brand-teal/10 border-r-2 border-brand-teal p-3 rounded-lg text-xs text-gray-300">
                                    <span class="text-brand-teal font-bold block mb-1">پاسخ شما:</span>
                                    ${msg.reply}
                                </div>
                            ` : `
                                <div class="flex gap-2">
                                    <input type="text" id="reply-${msg.id}" class="w-full bg-brand-dark border border-gray-600 rounded-lg px-3 py-2 text-sm focus:border-brand-teal" placeholder="پاسخ را بنویسید...">
                                    <button onclick="window.replySupportMessage('${msg.id}')" class="bg-brand-teal hover:bg-teal-600 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-lg transition whitespace-nowrap">ارسال پاسخ</button>
                                </div>
                            `}
                        </div>
                    `;}).join('')}
                </div>
            `;
        }
    }

    // --- Admin Actions ---

    window.addQuestion = () => {
        if(currentUser.role !== 'superadmin') return showToast('دسترسی غیرمجاز', 'error');

        const day = parseInt(document.getElementById('newQDay').value);
        let ageGroup = document.getElementById('newQAge').value;
        const type = document.getElementById('newQType').value;
        const points = parseInt(document.getElementById('newQPoints').value);
        
        const bombCheckbox = document.getElementById('newQBomb');
        let isBomb = bombCheckbox ? bombCheckbox.checked : false;

        const text = document.getElementById('newQText').value.trim();
        
        if (!text || isNaN(points)) return showToast('اطلاعات سوال ناقص است', 'error');

        state.questions.push({
            id: generateId(),
            day,
            type,
            ageGroup,
            points: isBomb ? 100 : points,
            isBomb,
            text,
            claimedBy: null
        });
        saveState();
        showToast('سوال با موفقیت اضافه شد', 'success');
        renderAdminDashboard('questions');
    };

    window.deleteQuestion = (id) => {
        if(currentUser.role !== 'superadmin') return showToast('دسترسی غیرمجاز', 'error');
        if (!confirm('آیا از حذف این سوال اطمینان دارید؟')) return;
        state.questions = state.questions.filter(q => q.id !== id);
        saveState();
        renderAdminDashboard('questions');
    };

    window.gradeAnswer = (ansId, action) => {
        const answer = state.answers.find(a => a.id === ansId);
        const question = state.questions.find(q => q.id === answer.questionId);
        const user = state.users.find(u => u.id === answer.userId);

        if (!answer || !question || !user) return;

        if (action === 'approve') {
            const scoreInput = document.getElementById(`score-${ansId}`);
            if(!scoreInput) return;
            const manualScore = parseInt(scoreInput.value);

            if (isNaN(manualScore)) return showToast('لطفا یک نمره معتبر وارد کنید', 'warning');
            if (manualScore < 0) return showToast('نمره نمی‌تواند منفی باشد', 'error');
            if (manualScore > question.points) return showToast(`نمره نمی‌تواند بیشتر از حداکثر مجاز (${question.points}) باشد`, 'error');

            // Handle Bomb Logic
            if (question.isBomb) {
                if (question.claimedBy && question.claimedBy !== user.id) {
                     // Strict check for bomb ownership
                     if (manualScore > 0) return showToast('این سوال بمب قبلا توسط شخص دیگری تصاحب شده است. نمره باید ۰ باشد.', 'error');
                } else if (manualScore > 0) {
                    question.claimedBy = user.id;
                }
            }
            
            user.score += manualScore;
            answer.status = 'approved';
            answer.scoreAwarded = manualScore;
            showToast(`پاسخ تایید شد. امتیاز ثبت شده: ${manualScore}`, 'success');
        } else {
            answer.status = 'rejected';
            answer.scoreAwarded = 0;
            showToast('پاسخ رد شد', 'info');
        }

        saveState();
        renderAdminDashboard('answers');
    };

    // --- Judge Management Actions ---

    window.addJudge = () => {
        if(currentUser.role !== 'superadmin') return showToast('دسترسی غیرمجاز', 'error');

        const name = document.getElementById('judgeName').value.trim();
        let nid = document.getElementById('judgeNID').value;
        const pass = document.getElementById('judgePass').value.trim();
        const group = document.getElementById('judgeGroup').value;
        
        nid = toEnglishDigits(nid).trim();

        if (!name || !nid || !pass) return showToast('تمام فیلدها الزامی هستند', 'error');
        if (state.judges.some(j => j.nationalId === nid)) return showToast('این کد ملی برای داور دیگری ثبت شده است', 'error');

        state.judges.push({
            id: generateId(),
            name,
            nationalId: nid,
            password: pass,
            assignedAgeGroup: group
        });
        saveState();
        showToast('داور جدید با موفقیت ثبت شد', 'success');
        renderAdminDashboard('judges');
    };

    window.deleteJudge = (id) => {
        if(currentUser.role !== 'superadmin') return showToast('دسترسی غیرمجاز', 'error');
        if (!confirm('آیا از حذف این داور اطمینان دارید؟')) return;
        state.judges = state.judges.filter(j => j.id !== id);
        saveState();
        renderAdminDashboard('judges');
    };

    // --- General Admin Actions ---

    window.saveConfig = () => {
        if(currentUser.role !== 'superadmin') return showToast('دسترسی غیرمجاز', 'error');
        const hTitle = document.getElementById('confHeader').value;
        const moral = document.getElementById('confMoral').value;
        state.config.headerTitle = hTitle;
        state.config.moralNote = moral;
        saveState();
        showToast('تنظیمات ذخیره شد', 'success');
    };

    window.adjustScore = (uId) => {
        if(currentUser.role !== 'superadmin') return showToast('دسترسی غیرمجاز', 'error');
        const user = state.users.find(u => u.id === uId);
        const newScore = prompt(`امتیاز فعلی ${user.firstName}: ${user.score}\nامتیاز جدید را وارد کنید:`, user.score);
        if (newScore !== null && !isNaN(newScore)) {
            user.score = parseInt(newScore);
            saveState();
            renderAdminDashboard('settings');
        }
    };

    window.deleteUser = (uId) => {
        if(currentUser.role !== 'superadmin') return showToast('دسترسی غیرمجاز', 'error');
        if (!confirm('این کاربر و تمام پاسخ‌هایش حذف خواهند شد. ادامه می‌دهید؟')) return;
        state.users = state.users.filter(u => u.id !== uId);
        state.answers = state.answers.filter(a => a.userId !== uId);
        state.questions.forEach(q => {
            if(q.claimedBy === uId) q.claimedBy = null;
        });
        saveState();
        renderAdminDashboard('settings');
    };

    // --- Init ---
    createParticleBackground();
    renderLogin();

})();