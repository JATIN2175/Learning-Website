/* global __firebase_config, __app_id, __initial_auth_token */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { initializeApp } from 'firebase/app';
import { 
    getAuth, 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword, 
    signOut, 
    onAuthStateChanged,
    signInAnonymously,
    signInWithCustomToken
} from 'firebase/auth';
import { 
    getFirestore, 
    collection, 
    addDoc, 
    serverTimestamp,
    setLogLevel
} from 'firebase/firestore';

// --- MOCK DATA ---
// In a real application, this would come from a database.
const courses = [
    {
        id: 'react-basics',
        title: 'React Basics',
        description: 'Learn the fundamentals of React, the popular JavaScript library for building user interfaces.',
        content: {
            text: `Welcome to React Basics! React is a declarative, efficient, and flexible JavaScript library for building user interfaces. It lets you compose complex UIs from small and isolated pieces of code called “components”. This course will cover the core concepts you need to get started.`,
            videoId: 'SqcY0GlETPk', // A relevant YouTube video ID
            quiz: {
                title: 'React Fundamentals Quiz',
                questions: [
                    { id: 'q1', text: 'What is JSX?', options: ['A JavaScript syntax extension', 'A templating engine', 'A CSS preprocessor'], correctAnswer: 'A JavaScript syntax extension' },
                    { id: 'q2', text: 'What function is used to render a React component?', options: ['render()', 'ReactDOM.render()', 'componentDidMount()'], correctAnswer: 'ReactDOM.render()' },
                    { id: 'q3', text: 'How do you pass data to a component from its parent?', options: ['State', 'Props', 'Methods'], correctAnswer: 'Props' }
                ]
            }
        }
    },
    {
        id: 'javascript-es6',
        title: 'Modern JavaScript (ES6+)',
        description: 'Explore the powerful features introduced in ES6 and beyond, like arrow functions, promises, and async/await.',
        content: {
            text: `This course dives into modern JavaScript features that make your code more powerful and readable. We'll explore concepts like 'let' and 'const', arrow functions, template literals, destructuring, promises, and the async/await syntax for handling asynchronous operations gracefully.`,
            videoId: 'VlPiVmYuoqw', // A relevant YouTube video ID
            quiz: {
                title: 'ES6+ Features Quiz',
                questions: [
                    { id: 'q1', text: 'Which keyword is used for block-scoped variables?', options: ['var', 'let', 'const'], correctAnswer: 'let' },
                    { id: 'q2', text: 'What does `async/await` help with?', options: ['Styling components', 'Synchronous code', 'Handling promises'], correctAnswer: 'Handling promises' },
                    { id: 'q3', text: 'Which of these is NOT an ES6 feature?', options: ['Arrow Functions', 'jQuery selectors', 'Promises'], correctAnswer: 'jQuery selectors' }
                ]
            }
        }
    }
];

// --- FIREBASE CONFIGURATION ---
// These global variables are provided by the environment.
const firebaseConfig = typeof __firebase_config !== 'undefined' 
    ? JSON.parse(__firebase_config) 
    : {
        apiKey: "AIzaSyBfv0mA3Hv92FI2HKIi4ujaY1pnOFmenIQ",
        authDomain: "et617-23e42.firebaseapp.com",
        projectId: "et617-23e42",
        storageBucket: "et617-23e42.firebasestorage.app",
        messagingSenderId: "437227155169",
        appId: "1:437227155169:web:5a2320ae5acfd4099951a0",
        measurementId: "G-PHV62D6K5M"
      }; // Fallback for local dev

const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-learning-app';

// --- MAIN APP COMPONENT ---
export default function App() {
    // --- STATE MANAGEMENT ---
    const [page, setPage] = useState('auth'); // 'auth', 'dashboard', 'course'
    const [user, setUser] = useState(null);
    const [userId, setUserId] = useState(null);
    const [isAuthReady, setIsAuthReady] = useState(false);
    const [currentCourse, setCurrentCourse] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    
    // --- FIREBASE & SESSION REFERENCES ---
    const dbRef = useRef(null);
    const authRef = useRef(null);
    const sessionIdRef = useRef(crypto.randomUUID());

    // --- FIREBASE INITIALIZATION & AUTH LISTENER ---
    useEffect(() => {
        try {
            const app = initializeApp(firebaseConfig);
            const auth = getAuth(app);
            const db = getFirestore(app);
            setLogLevel('debug'); // For detailed Firestore logs

            dbRef.current = db;
            authRef.current = auth;

            const unsubscribe = onAuthStateChanged(auth, async (user) => {
                if (user) {
                    setUser(user);
                    setUserId(user.uid);
                    setPage('dashboard');
                } else {
                    setUser(null);
                    setUserId(null);
                    setPage('auth');
                     // If no initial token, sign in anonymously for session tracking
                    if (typeof __initial_auth_token === 'undefined' || !__initial_auth_token) {
                        await signInAnonymously(auth);
                    }
                }
                setIsAuthReady(true);
                setLoading(false);
            });
            
            // Sign in with custom token if provided
            if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
                 signInWithCustomToken(auth, __initial_auth_token).catch(err => {
                    console.error("Error signing in with custom token:", err);
                    setError("Failed to authenticate session.");
                 });
            }

            return () => unsubscribe();
        } catch (e) {
            console.error("Firebase initialization error:", e);
            setError("Could not connect to services. Please refresh.");
            setLoading(false);
        }
    }, []);

    // --- CLICKSTREAM TRACKING FUNCTION ---
    const logUserActivity = useCallback(async (eventType, details = {}) => {
        if (!dbRef.current || !isAuthReady) {
            console.log("Firestore not ready, skipping log for:", eventType);
            return;
        }
        
        // Use the authenticated user's ID if available, otherwise generate one for the session
        const currentUserId = authRef.current?.currentUser?.uid || 'anonymous_' + sessionIdRef.current;

        const logData = {
            timestamp: serverTimestamp(),
            userId: currentUserId,
            sessionId: sessionIdRef.current,
            appId: appId,
            eventType,
            pageURL: window.location.href,
            details: {
                page,
                courseId: currentCourse?.id || null,
                ...details
            }
        };

        try {
            const docRef = await addDoc(collection(dbRef.current, 'clickstream_learning_app'), logData);
            console.log("Logged event:", eventType, "with doc ID:", docRef.id);
        } catch (error) {
            console.error("Error logging activity: ", error);
        }
    }, [page, currentCourse, isAuthReady, appId]);

    // --- NAVIGATION & HANDLERS ---
    const handleSelectCourse = (course) => {
        logUserActivity('course_select', { elementId: `course-card-${course.id}`, courseTitle: course.title });
        setCurrentCourse(course);
        setPage('course');
    };

    const handleBackToDashboard = () => {
        logUserActivity('navigation_click', { elementId: 'back-to-dashboard' });
        setCurrentCourse(null);
        setPage('dashboard');
    };

    const handleLogout = async () => {
        if (!authRef.current) return;
        logUserActivity('logout');
        try {
            await signOut(authRef.current);
            // The onAuthStateChanged listener will handle page changes
            sessionIdRef.current = crypto.randomUUID(); // Start a new session on logout
        } catch (err) {
            console.error("Logout error:", err);
            setError("Failed to log out.");
        }
    };

    // --- RENDER LOGIC ---
    if (loading) {
        return <div className="flex items-center justify-center h-screen bg-gray-100"><div className="text-xl font-semibold">Loading Platform...</div></div>;
    }

    const renderPage = () => {
        switch (page) {
            case 'auth':
                return <AuthComponent auth={authRef.current} setError={setError} logUserActivity={logUserActivity} />;
            case 'dashboard':
                return <DashboardComponent user={user} onSelectCourse={handleSelectCourse} onLogout={handleLogout} logUserActivity={logUserActivity} />;
            case 'course':
                return <CourseComponent course={currentCourse} onBack={handleBackToDashboard} logUserActivity={logUserActivity} />;
            default:
                return <AuthComponent auth={authRef.current} setError={setError} logUserActivity={logUserActivity} />;
        }
    };

    return (
        // Simplified main container to match screenshot
        <div className="p-8 font-sans">
            {error && <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg relative mb-4" role="alert">{error}</div>}
            {renderPage()}
        </div>
    );
}

// --- SUB-COMPONENTS ---

function AuthComponent({ auth, setError, logUserActivity }) {
    const [isRegister, setIsRegister] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    useEffect(() => {
        logUserActivity('page_view', { pageName: 'Authentication' });
    }, [logUserActivity]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!email || !password) {
            setError("Please enter both email and password.");
            return;
        }
        setIsSubmitting(true);
        setError('');
        try {
            if (isRegister) {
                await createUserWithEmailAndPassword(auth, email, password);
                logUserActivity('register_success', { email });
            } else {
                await signInWithEmailAndPassword(auth, email, password);
                logUserActivity('login_success', { email });
            }
            // onAuthStateChanged in App will handle the redirect
        } catch (err) {
            setError(err.message);
            logUserActivity(isRegister ? 'register_fail' : 'login_fail', { error: err.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="max-w-md mx-auto mt-10">
            <div className="bg-white p-8 rounded-xl shadow-lg">
                <h2 className="text-3xl font-bold text-center text-gray-900 mb-2">{isRegister ? 'Create Account' : 'Welcome Back'}</h2>
                <p className="text-center text-gray-500 mb-8">{isRegister ? 'Join to start your learning journey.' : 'Sign in to continue.'}</p>
                <form onSubmit={handleSubmit}>
                    <div className="mb-4">
                        <label className="block text-gray-700 text-sm font-bold mb-2" htmlFor="email">Email Address</label>
                        <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="you@example.com" />
                    </div>
                    <div className="mb-6">
                        <label className="block text-gray-700 text-sm font-bold mb-2" htmlFor="password">Password</label>
                        <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="••••••••" />
                    </div>
                    <button type="submit" disabled={isSubmitting} className="w-full bg-blue-600 text-white font-bold py-2 px-4 rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50 disabled:bg-blue-300 transition-colors">
                        {isSubmitting ? 'Processing...' : (isRegister ? 'Register' : 'Login')}
                    </button>
                </form>
                <p className="text-center text-sm text-gray-600 mt-6">
                    {isRegister ? 'Already have an account?' : "Don't have an account?"}
                    <button onClick={() => setIsRegister(!isRegister)} className="font-bold text-blue-600 hover:underline ml-1">
                        {isRegister ? 'Login' : 'Register'}
                    </button>
                </p>
            </div>
        </div>
    );
}

// This is the updated Dashboard component to match your screenshot
function DashboardComponent({ user, onSelectCourse, onLogout, logUserActivity }) {
     useEffect(() => {
        logUserActivity('page_view', { pageName: 'Dashboard' });
    }, [logUserActivity]);
    
    return (
        <div>
            <h1 className="text-2xl font-bold">Learning Dashboard</h1>
            <p className="mb-4">Welcome back, {user?.email || 'Learner'}!</p>
            <button onClick={onLogout} className="underline text-blue-600 mb-8">Logout</button>
            
            <div>
                {courses.map(course => (
                    <div key={course.id} className="mb-6">
                        <h3 
                            onClick={() => onSelectCourse(course)} 
                            className="text-xl font-bold underline cursor-pointer"
                        >
                            {course.title}
                        </h3>
                        <p>{course.description}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}

function CourseComponent({ course, onBack, logUserActivity }) {
    const videoRef = useRef(null);
    
    useEffect(() => {
        logUserActivity('page_view', { pageName: 'Course', courseTitle: course.title });

        const video = videoRef.current;
        if (!video) return;

        const handlePlay = () => logUserActivity('video_play', { videoTime: video.currentTime });
        const handlePause = () => logUserActivity('video_pause', { videoTime: video.currentTime });
        const handleSeek = () => logUserActivity('video_seek', { videoTime: video.currentTime });
        const handleEnd = () => logUserActivity('video_end', { videoTime: video.currentTime });

        video.addEventListener('play', handlePlay);
        video.addEventListener('pause', handlePause);
        video.addEventListener('seeked', handleSeek);
        video.addEventListener('ended', handleEnd);

        return () => {
            video.removeEventListener('play', handlePlay);
            video.removeEventListener('pause', handlePause);
            video.removeEventListener('seeked', handleSeek);
            video.removeEventListener('ended', handleEnd);
        };
    }, [course, logUserActivity]);

    return (
        <div>
            <button onClick={onBack} className="mb-6 bg-gray-200 text-gray-800 font-semibold py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors">&larr; Back to Dashboard</button>
            <div className="bg-white p-8 rounded-xl shadow-lg">
                <h1 className="text-4xl font-bold mb-4">{course.title}</h1>
                
                <section id="course-text" className="prose max-w-none mb-8">
                    <p>{course.content.text}</p>
                </section>

                <section id="course-video" className="mb-8">
                    <h2 className="text-2xl font-bold mb-4">Instructional Video</h2>
                    <div className="aspect-w-16 aspect-h-9 rounded-lg overflow-hidden">
                         <iframe 
                            ref={videoRef}
                            className="w-full h-full"
                            src={`https://www.youtube.com/embed/${course.content.videoId}?enablejsapi=1`}
                            title="YouTube video player" 
                            frameBorder="0" 
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                            allowFullScreen
                        ></iframe>
                    </div>
                </section>

                <section id="course-quiz">
                     <QuizComponent quiz={course.content.quiz} logUserActivity={logUserActivity} />
                </section>
            </div>
        </div>
    );
}

function QuizComponent({ quiz, logUserActivity }) {
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [selectedAnswer, setSelectedAnswer] = useState(null);
    const [score, setScore] = useState(0);
    const [showResult, setShowResult] = useState(false);

    const currentQuestion = quiz.questions[currentQuestionIndex];

    const handleAnswerSelect = (option) => {
        setSelectedAnswer(option);
        logUserActivity('quiz_answer_select', { 
            questionId: currentQuestion.id, 
            questionText: currentQuestion.text,
            selectedAnswer: option
        });
    };

    const handleSubmit = () => {
        const isCorrect = selectedAnswer === currentQuestion.correctAnswer;
        if (isCorrect) {
            setScore(prev => prev + 1);
        }
        
        logUserActivity('quiz_attempt', {
            questionId: currentQuestion.id,
            questionText: currentQuestion.text,
            submittedAnswer: selectedAnswer,
            isCorrect: isCorrect
        });

        setSelectedAnswer(null);

        if (currentQuestionIndex < quiz.questions.length - 1) {
            setCurrentQuestionIndex(prev => prev + 1);
        } else {
            setShowResult(true);
            logUserActivity('quiz_complete', { finalScore: score + (isCorrect ? 1 : 0), totalQuestions: quiz.questions.length });
        }
    };

    if (showResult) {
        return (
            <div className="bg-blue-50 p-6 rounded-lg text-center">
                <h3 className="text-2xl font-bold">Quiz Complete!</h3>
                <p className="text-xl mt-2">Your score: <span className="font-bold">{score} / {quiz.questions.length}</span></p>
            </div>
        );
    }

    return (
        <div className="border-t pt-8">
            <h2 className="text-2xl font-bold mb-4">{quiz.title}</h2>
            <div className="bg-gray-50 p-6 rounded-lg">
                <p className="font-semibold text-lg mb-4">Question {currentQuestionIndex + 1}/{quiz.questions.length}: {currentQuestion.text}</p>
                <div className="space-y-3">
                    {currentQuestion.options.map(option => (
                        <button 
                            key={option} 
                            onClick={() => handleAnswerSelect(option)}
                            className={`block w-full text-left p-3 rounded-lg border-2 transition-colors ${selectedAnswer === option ? 'bg-blue-200 border-blue-500' : 'bg-white hover:bg-gray-100 border-gray-300'}`}
                        >
                            {option}
                        </button>
                    ))}
                </div>
                <button 
                    onClick={handleSubmit} 
                    disabled={!selectedAnswer}
                    className="mt-6 bg-green-600 text-white font-bold py-2 px-6 rounded-lg hover:bg-green-700 disabled:bg-gray-400"
                >
                    Submit Answer
                </button>
            </div>
        </div>
    );
}
