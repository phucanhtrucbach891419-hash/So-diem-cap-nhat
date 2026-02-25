import React, { useState, useEffect, useMemo, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
import {
  Search,
  Users,
  BookOpen,
  CheckCircle2,
  XCircle,
  Plus,
  ChevronLeft,
  Trophy,
  Settings,
  Calendar,
  List,
  UserCheck,
  UserX,
  MessageSquare,
  Award,
  ChevronRight,
  Save,
  Download,
  Trash2,
  Cloud,
  CloudOff,
  RefreshCw,
  Check,
  Mail,
  Lock,
  LogOut,
} from 'lucide-react';

// --- FIREBASE SETUP ---
const firebaseConfig =
  typeof __firebase_config !== 'undefined'
    ? JSON.parse(__firebase_config)
    : {
        apiKey: 'AIzaSyCHpUM9awRn-4LfFGJtULDq9oa51UeD2Y4',
        authDomain: 'student-results-c8009.firebaseapp.com',
        projectId: 'student-results-c8009',
        storageBucket: 'student-results-c8009.firebasestorage.app',
        messagingSenderId: '893797720384',
        appId: '1:893797720384:web:d6ad6d8052a38522f5daa5',
      };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const INITIAL_CLASSES = [];
const INITIAL_STUDENTS = {};

const KNOWLEDGE_LEVELS = [
  {
    id: 'HTT',
    label: 'HTT',
    activeClass: 'bg-blue-500 text-white border-blue-600 shadow-inner',
  },
  {
    id: 'HT',
    label: 'HT',
    activeClass: 'bg-emerald-500 text-white border-emerald-600 shadow-inner',
  },
  {
    id: 'CHT',
    label: 'CHT',
    activeClass: 'bg-red-500 text-white border-red-600 shadow-inner',
  },
];

const ATTITUDE_LEVELS = [
  {
    id: 'T',
    label: 'Tốt',
    activeClass: 'bg-blue-500 text-white border-blue-600 shadow-inner',
  },
  {
    id: 'D',
    label: 'Đạt',
    activeClass: 'bg-emerald-500 text-white border-emerald-600 shadow-inner',
  },
  {
    id: 'C',
    label: 'Cố gắng',
    activeClass: 'bg-orange-500 text-white border-orange-600 shadow-inner',
  },
];

// Hàm hỗ trợ lấy dữ liệu tức thì từ điện thoại (Tránh màn hình trắng)
const getLocalData = (key, fallback) => {
  try {
    const local = localStorage.getItem('tin_hoc_data');
    if (local) {
      const parsed = JSON.parse(local);
      return parsed[key] || fallback;
    }
  } catch (e) {
    console.error('Lỗi đọc dữ liệu máy:', e);
  }
  return fallback;
};

const App = () => {
  // --- STATE (Ưu tiên lấy từ LocalStorage trước để ứng dụng hiện lên ngay lập tức) ---
  const [classes, setClasses] = useState(() =>
    getLocalData('classes', INITIAL_CLASSES)
  );
  const [students, setStudents] = useState(() =>
    getLocalData('students', INITIAL_STUDENTS)
  );
  const [lessons, setLessons] = useState(() => getLocalData('lessons', {}));
  const [grades, setGrades] = useState(() => getLocalData('grades', {}));

  const [activeTab, setActiveTab] = useState('lessons');
  const [selectedClass, setSelectedClass] = useState(() => {
    const cls = getLocalData('classes', []);
    return cls.length > 0 ? cls[0].id : '';
  });
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [user, setUser] = useState(null);
  const [isReady, setIsReady] = useState(
    () => !!localStorage.getItem('tin_hoc_data')
  );
  const [cloudStatus, setCloudStatus] = useState('synced');

  // --- STATE CHO ĐĂNG NHẬP ---
  const [authMode, setAuthMode] = useState(null);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  const isInitialMount = useRef(true);

  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    type: '',
    id: null,
    message: '',
  });
  const [alertDialog, setAlertDialog] = useState({
    isOpen: false,
    message: '',
  });

  const showAlert = (message) => setAlertDialog({ isOpen: true, message });

  const executeConfirm = () => {
    if (confirmDialog.type === 'lesson') {
      const lessonId = confirmDialog.id;
      setLessons((prev) => ({
        ...prev,
        [selectedClass]: prev[selectedClass].filter((l) => l.id !== lessonId),
      }));
      setGrades((prev) => {
        const newGrades = { ...prev };
        delete newGrades[lessonId];
        return newGrades;
      });
      if (selectedLesson === lessonId) setSelectedLesson(null);
    } else if (confirmDialog.type === 'class') {
      const classId = confirmDialog.id;
      const newClasses = classes.filter((c) => c.id !== classId);
      setClasses(newClasses);
      const newStudents = { ...students };
      delete newStudents[classId];
      setStudents(newStudents);
      if (selectedClass === classId) {
        setSelectedClass(newClasses.length > 0 ? newClasses[0].id : '');
      }
    } else if (confirmDialog.type === 'markAll') {
      const newGrades = { ...grades[selectedLesson] };
      (students[selectedClass] || []).forEach((student) => {
        newGrades[student.id] = {
          present: true,
          knowledge: 'HT',
          attitude: 'D',
          score: newGrades[student.id]?.score || '',
          note: newGrades[student.id]?.note || '',
        };
      });
      setGrades((prev) => ({ ...prev, [selectedLesson]: newGrades }));
    }
    setConfirmDialog({ isOpen: false, type: '', id: null, message: '' });
  };

  // --- XỬ LÝ ĐĂNG NHẬP / ĐĂNG KÝ ---
  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');
    setIsAuthLoading(true);
    try {
      await createUserWithEmailAndPassword(auth, authEmail, authPassword);
      setAuthMode(null);
      setAuthEmail('');
      setAuthPassword('');
      showAlert(
        'Tuyệt vời! Tài khoản đã tạo và dữ liệu đã được đồng bộ lên mây.'
      );
    } catch (err) {
      setAuthError('Lỗi: Email đã được sử dụng hoặc mật khẩu quá ngắn!');
    }
    setIsAuthLoading(false);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setIsAuthLoading(true);
    try {
      await signInWithEmailAndPassword(auth, authEmail, authPassword);
      setAuthMode(null);
      setAuthEmail('');
      setAuthPassword('');
      showAlert('Đăng nhập thành công! Đang tải dữ liệu của cô về máy...');
    } catch (err) {
      setAuthError('Sai Email hoặc Mật khẩu!');
    }
    setIsAuthLoading(false);
  };

  const handleLogout = async () => {
    await signOut(auth);
    showAlert(
      'Đã đăng xuất. Cô đang dùng ở chế độ Ẩn danh (Dữ liệu chỉ lưu trên máy này).'
    );
  };

  // --- 1. FIREBASE AUTH (Khắc phục lỗi Đăng nhập ẩn danh làm mất UID) ---
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
      } else {
        try {
          if (
            typeof __initial_auth_token !== 'undefined' &&
            __initial_auth_token
          ) {
            await signInWithCustomToken(auth, __initial_auth_token);
          } else {
            await signInAnonymously(auth);
          }
        } catch (error) {
          console.error('Auth Error', error);
          setCloudStatus('error');
        }
      }
    });
    return () => unsubscribe();
  }, []);

  // --- 2. FIREBASE LOAD (Đồng bộ Đám mây về máy) ---
  useEffect(() => {
    if (!user) return;
    const loadData = async () => {
      const appId = typeof __app_id !== 'undefined' ? __app_id : 'tin-hoc-v1';
      const docRef = doc(
        db,
        'artifacts',
        appId,
        'users',
        user.uid,
        'app_data',
        'tin_hoc_data'
      );
      try {
        const docSnap = await getDoc(docRef);
        const rawLocal = localStorage.getItem('tin_hoc_data');
        const localBackup = rawLocal ? JSON.parse(rawLocal) : null;
        const localHasData =
          localBackup &&
          ((localBackup.classes && localBackup.classes.length > 0) ||
            (localBackup.students &&
              Object.keys(localBackup.students).length > 0));

        if (docSnap.exists()) {
          const data = docSnap.data();
          const cloudHasData =
            (data.classes && data.classes.length > 0) ||
            (data.students && Object.keys(data.students).length > 0);

          // Chỉ lấy dữ liệu từ mây nếu mây có dữ liệu, KHÔNG ghi đè sổ điểm bằng đám mây trống
          if (cloudHasData || !localHasData) {
            if (data.classes) setClasses(data.classes);
            if (data.students) setStudents(data.students);
            if (data.lessons) setLessons(data.lessons);
            if (data.grades) setGrades(data.grades);

            if (data.classes && data.classes.length > 0 && !selectedClass) {
              setSelectedClass(data.classes[0].id);
            }
          }
        } else if (localHasData) {
          // Mây chưa có gì nhưng máy điện thoại có -> Tự đẩy từ máy lên mây ngay
          await setDoc(docRef, localBackup, { merge: true });
        }

        setIsReady(true);
        isInitialMount.current = false;
        setCloudStatus('synced');
      } catch (error) {
        console.error('Load error:', error);
        setCloudStatus('error');
        setIsReady(true);
        isInitialMount.current = false;
      }
    };
    loadData();
    // eslint-disable-next-line
  }, [user]);

  // --- 3. DUAL-SAVE (Lưu Kép Tức Thời) ---
  useEffect(() => {
    if (!isReady || isInitialMount.current) return;

    // LƯU 1: Tức thời vào LocalStorage của điện thoại (Không bao giờ mất)
    const currentData = { classes, students, lessons, grades };
    localStorage.setItem('tin_hoc_data', JSON.stringify(currentData));

    // LƯU 2: Đẩy lên đám mây sau 1 giây
    if (!user) return;
    const saveDataToCloud = async () => {
      setCloudStatus('saving');
      const appId = typeof __app_id !== 'undefined' ? __app_id : 'tin-hoc-v1';
      const docRef = doc(
        db,
        'artifacts',
        appId,
        'users',
        user.uid,
        'app_data',
        'tin_hoc_data'
      );
      try {
        await setDoc(docRef, currentData, { merge: true });
        setCloudStatus('synced');
      } catch (error) {
        console.error('Save error:', error);
        setCloudStatus('error');
      }
    };

    const timeoutId = setTimeout(() => saveDataToCloud(), 1000);
    return () => clearTimeout(timeoutId);
  }, [classes, students, lessons, grades, isReady, user]);

  // --- ACTIONS ---
  const handleAddLesson = (e) => {
    e.preventDefault();
    const lessonName = e.target.lessonName.value;
    if (!lessonName) return;

    const newLesson = {
      id: `lesson_${Date.now()}`,
      name: lessonName,
      date: new Date().toISOString().split('T')[0],
    };

    setLessons((prev) => ({
      ...prev,
      [selectedClass]: [newLesson, ...(prev[selectedClass] || [])],
    }));
    e.target.reset();
  };

  const handleDeleteLesson = (lessonId) => {
    setConfirmDialog({
      isOpen: true,
      type: 'lesson',
      id: lessonId,
      message:
        'Cô có chắc chắn muốn xóa bài học này và toàn bộ điểm số của nó?',
    });
  };

  const initGradesForLesson = (lessonId) => {
    if (!grades[lessonId]) {
      const initialLessonGrades = {};
      (students[selectedClass] || []).forEach((student) => {
        initialLessonGrades[student.id] = {
          present: true,
          knowledge: '',
          attitude: '',
          score: '',
          note: '',
        };
      });
      setGrades((prev) => ({ ...prev, [lessonId]: initialLessonGrades }));
    }
    setSelectedLesson(lessonId);
  };

  const updateGrade = (studentId, field, value) => {
    setGrades((prev) => ({
      ...prev,
      [selectedLesson]: {
        ...prev[selectedLesson],
        [studentId]: {
          ...prev[selectedLesson]?.[studentId],
          [field]: value,
        },
      },
    }));
  };

  const markAllDefault = () => {
    setConfirmDialog({
      isOpen: true,
      type: 'markAll',
      id: null,
      message: 'Đánh dấu tất cả học sinh đi học, mức Đạt (HT/Đ)?',
    });
  };

  const classLessons = lessons[selectedClass] || [];
  const currentStudents = students[selectedClass] || [];
  const currentLessonData = lessons[selectedClass]?.find(
    (l) => l.id === selectedLesson
  );

  const [newClassName, setNewClassName] = useState('');
  const [editingClassStr, setEditingClassStr] = useState('');

  const handleAddClass = (e) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    const newId = newClassName.trim().toUpperCase().replace(/\s+/g, '_');
    if (classes.find((c) => c.id === newId)) {
      showAlert('Lớp này đã tồn tại!');
      return;
    }
    setClasses([...classes, { id: newId, name: newClassName.trim() }]);
    setStudents({ ...students, [newId]: [] });
    if (!selectedClass) setSelectedClass(newId);
    setNewClassName('');
  };

  const handleDeleteClass = (classId) => {
    setConfirmDialog({
      isOpen: true,
      type: 'class',
      id: classId,
      message:
        'Cô có chắc chắn muốn xóa lớp này và toàn bộ danh sách học sinh?',
    });
  };

  const handleSaveStudents = (classId) => {
    const lines = editingClassStr
      .split('\n')
      .filter((line) => line.trim() !== '');
    const newStudentsList = lines.map((name, index) => ({
      id: `${classId}_s_${Date.now()}_${index}`,
      name: name.trim(),
    }));
    setStudents({ ...students, [classId]: newStudentsList });
    showAlert(
      `Đã lưu ${newStudentsList.length} học sinh cho lớp ${
        classes.find((c) => c.id === classId)?.name
      }!`
    );
  };

  const handleExportCSV = () => {
    if (!lessons[selectedClass] || lessons[selectedClass].length === 0) {
      showAlert('Chưa có dữ liệu bài học nào để xuất!');
      return;
    }
    let csvContent = '\uFEFF';
    csvContent +=
      'Họ và Tên,Bài học,Ngày,Điểm danh,Kiến thức,Thái độ,Điểm,Ghi chú\n';
    const classStudentList = students[selectedClass] || [];
    const classLessonList = lessons[selectedClass] || [];
    classStudentList.forEach((student) => {
      classLessonList.forEach((lesson) => {
        const grade = grades[lesson.id]?.[student.id] || {};
        const present = grade.present !== false ? 'Có mặt' : 'Vắng';
        const knowledge = grade.knowledge || '';
        const attitude = grade.attitude || '';
        const score = grade.score || '';
        const note = (grade.note || '').replace(/,/g, ' ');
        if (grade.knowledge || grade.attitude || grade.present === false) {
          csvContent += `${student.name},${lesson.name},${lesson.date},${present},${knowledge},${attitude},${score},${note}\n`;
        }
      });
    });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `Bao_Cao_${selectedClass}_${new Date().toISOString().split('T')[0]}.csv`
    );
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Ẩn màn hình loading nếu đã có dữ liệu lưu máy, cho phép dùng app ngay lập tức
  if (!isReady) {
    return (
      <div className="fixed inset-0 bg-slate-900 flex items-center justify-center flex-col gap-4">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-white font-bold text-sm tracking-widest uppercase">
          Đang tải sổ điểm...
        </p>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-900 flex justify-center sm:p-4 font-sans text-slate-900 select-none antialiased overflow-hidden">
      <div className="w-full h-full max-w-[400px] bg-[#FFF9F5] sm:rounded-[40px] shadow-2xl overflow-hidden flex flex-col relative">
        {/* CLOUD STATUS INDICATOR */}
        <div className="absolute top-4 right-6 z-[100] flex items-center gap-2">
          {cloudStatus === 'saving' && (
            <RefreshCw
              size={14}
              className="text-white animate-spin opacity-80"
            />
          )}
          {cloudStatus === 'synced' && (
            <div className="flex items-center gap-1 opacity-60 bg-black/20 px-2 py-1 rounded-full backdrop-blur-sm">
              <Cloud size={14} className="text-white" />
              <Check size={10} className="text-white -ml-1.5 -mb-1" />
            </div>
          )}
          {cloudStatus === 'error' && (
            <div className="flex items-center gap-1 opacity-80 bg-red-500/80 px-2 py-1 rounded-full backdrop-blur-sm">
              <CloudOff size={14} className="text-white animate-pulse" />
            </div>
          )}
        </div>

        {/* HEADER */}
        {!selectedLesson ? (
          <header className="flex-none bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 text-white pt-12 pb-6 px-6 rounded-b-[32px] shadow-md z-20">
            <h1 className="text-2xl font-black tracking-tight leading-none mb-1 text-transparent bg-clip-text bg-gradient-to-r from-white to-yellow-200">
              HỌC TẬP TIN HỌC
            </h1>
            <p className="text-orange-50 text-[10px] font-bold uppercase tracking-widest opacity-90 mb-4">
              Sổ điểm cá nhân
            </p>

            <div className="bg-white/20 backdrop-blur-md p-1.5 rounded-2xl flex gap-1 overflow-x-auto no-scrollbar">
              {classes.length === 0 ? (
                <span className="text-sm font-medium px-3 py-2 text-orange-100">
                  Chưa có lớp nào
                </span>
              ) : (
                classes.map((cls) => (
                  <button
                    key={cls.id}
                    onClick={() => setSelectedClass(cls.id)}
                    className={`flex-1 py-2 px-3 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${
                      selectedClass === cls.id
                        ? 'bg-white text-orange-700 shadow-sm scale-100'
                        : 'text-white/80 hover:bg-white/10 scale-95'
                    }`}
                  >
                    {cls.name}
                  </button>
                ))
              )}
            </div>
          </header>
        ) : (
          <header className="flex-none bg-white border-b border-orange-100 pt-12 pb-4 px-4 z-20 sticky top-0 flex items-center gap-3">
            <button
              onClick={() => {
                setSelectedLesson(null);
                setSearchQuery('');
              }}
              className="p-2 bg-slate-50 text-slate-600 rounded-full active:bg-slate-200 transition-colors"
            >
              <ChevronLeft size={24} />
            </button>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold text-orange-600 uppercase tracking-widest">
                {selectedClass} • Đánh giá
              </p>
              <h2 className="text-base font-black text-slate-800 truncate">
                {currentLessonData?.name}
              </h2>
            </div>
            <button
              onClick={markAllDefault}
              className="px-3 py-1.5 bg-blue-50 text-blue-600 text-[10px] font-black uppercase rounded-xl active:bg-blue-100"
            >
              Chấm nhanh
            </button>
          </header>
        )}

        {/* MAIN CONTENT */}
        {activeTab === 'lessons' && !selectedLesson && (
          <main className="flex-1 overflow-y-auto no-scrollbar p-5 pb-24 space-y-6">
            {!selectedClass ? (
              <div className="bg-white rounded-[24px] p-8 text-center border border-dashed border-orange-200 mt-10">
                <Users size={32} className="mx-auto text-orange-200 mb-3" />
                <p className="text-sm font-bold text-orange-800/40 leading-relaxed">
                  Cô chưa có lớp học nào.
                  <br />
                  Hãy sang tab "Lớp học" ở dưới đáy màn hình để tạo lớp nhé!
                </p>
              </div>
            ) : (
              <>
                <form
                  onSubmit={handleAddLesson}
                  className="bg-white p-4 rounded-[24px] shadow-sm border border-orange-50 flex gap-2"
                >
                  <div className="flex-1 bg-slate-50 rounded-[16px] flex items-center px-3">
                    <BookOpen size={18} className="text-slate-400 mr-2" />
                    <input
                      name="lessonName"
                      type="text"
                      placeholder="Nhập tên bài học mới..."
                      className="w-full bg-transparent border-none focus:outline-none py-3 text-sm font-bold text-slate-700"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-12 h-12 bg-orange-500 text-white rounded-[16px] flex items-center justify-center active:scale-95 transition-transform shadow-md shadow-orange-200"
                  >
                    <Plus size={24} />
                  </button>
                </form>

                <div>
                  <div className="flex justify-between items-center mb-3 px-1">
                    <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">
                      Tiến trình lớp {selectedClass}
                    </h3>
                    <span className="text-[10px] font-bold bg-slate-200 text-slate-500 px-2 py-0.5 rounded-full">
                      {classLessons.length} bài
                    </span>
                  </div>

                  {classLessons.length === 0 ? (
                    <div className="bg-white rounded-[24px] p-8 text-center border border-dashed border-orange-200">
                      <BookOpen
                        size={32}
                        className="mx-auto text-orange-100 mb-3"
                      />
                      <p className="text-sm font-bold text-orange-800/40 leading-relaxed">
                        Chưa có bài học nào.
                        <br />
                        Hãy thêm bài học để bắt đầu đánh giá!
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {classLessons.map((lesson) => {
                        const gradedCount = (
                          students[selectedClass] || []
                        ).filter(
                          (s) => grades[lesson.id]?.[s.id]?.knowledge
                        ).length;
                        const totalStudents = (students[selectedClass] || [])
                          .length;
                        return (
                          <div
                            key={lesson.id}
                            onClick={() => initGradesForLesson(lesson.id)}
                            className="bg-white p-4 rounded-[24px] shadow-sm border border-orange-50 flex items-center justify-between active:scale-[0.98] transition-all cursor-pointer group"
                          >
                            <div className="flex items-start gap-3 flex-1 min-w-0">
                              <div
                                className={`mt-1 w-2 h-2 rounded-full ${
                                  gradedCount === totalStudents
                                    ? 'bg-emerald-500'
                                    : gradedCount > 0
                                    ? 'bg-amber-400'
                                    : 'bg-slate-300'
                                }`}
                              />
                              <div className="flex-1 min-w-0">
                                <h4 className="font-bold text-slate-800 text-sm truncate">
                                  {lesson.name}
                                </h4>
                                <p className="text-[10px] font-medium text-slate-400 flex items-center gap-1 mt-1">
                                  <Calendar size={10} /> {lesson.date}
                                </p>
                              </div>
                            </div>
                            <div className="text-right pl-3">
                              <p className="text-[10px] font-black uppercase text-slate-400 mb-0.5">
                                Đã chấm
                              </p>
                              <p
                                className={`text-sm font-black ${
                                  gradedCount === totalStudents
                                    ? 'text-emerald-600'
                                    : 'text-amber-500'
                                }`}
                              >
                                {gradedCount}/{totalStudents}
                              </p>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteLesson(lesson.id);
                              }}
                              className="ml-2 p-2 text-slate-300 hover:text-red-500 active:scale-90 transition-all relative z-10"
                            >
                              <Trash2 size={18} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </main>
        )}

        {/* CHẤM ĐIỂM */}
        {activeTab === 'lessons' && selectedLesson && (
          <main className="flex-1 overflow-y-auto no-scrollbar p-4 pb-24 space-y-4 bg-slate-50">
            <div className="relative mb-2">
              <Search
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Tìm kiếm tên học sinh..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-[16px] pl-11 pr-4 py-3 text-sm font-bold text-slate-700 outline-none focus:border-orange-400 shadow-sm"
              />
            </div>
            {currentStudents
              .map((student, originalIndex) => ({ ...student, originalIndex }))
              .filter((student) =>
                student.name.toLowerCase().includes(searchQuery.toLowerCase())
              )
              .map((student) => {
                const studentGrade = grades[selectedLesson]?.[student.id] || {};
                const isPresent = studentGrade.present !== false;
                return (
                  <div
                    key={student.id}
                    className={`bg-white rounded-[24px] shadow-sm border transition-all duration-300 ${
                      !isPresent
                        ? 'border-red-100 bg-red-50/30 opacity-70'
                        : 'border-orange-50'
                    }`}
                  >
                    <div className="p-4 flex justify-between items-center border-b border-slate-50">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-orange-100 text-orange-700 rounded-full flex items-center justify-center font-black text-xs">
                          {student.originalIndex + 1}
                        </div>
                        <h3
                          className={`font-bold text-sm ${
                            !isPresent
                              ? 'text-slate-400 line-through'
                              : 'text-slate-800'
                          }`}
                        >
                          {student.name}
                        </h3>
                      </div>
                      <button
                        onClick={() =>
                          updateGrade(student.id, 'present', !isPresent)
                        }
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase transition-colors ${
                          isPresent
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-600'
                        }`}
                      >
                        {isPresent ? (
                          <>
                            <UserCheck size={14} /> Có mặt
                          </>
                        ) : (
                          <>
                            <UserX size={14} /> Vắng
                          </>
                        )}
                      </button>
                    </div>
                    {isPresent && (
                      <div className="p-4 space-y-4 animate-in fade-in duration-300">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1">
                              <BookOpen size={10} /> Kiến thức
                            </label>
                            <div className="flex gap-1 bg-slate-50 p-1 rounded-[14px]">
                              {KNOWLEDGE_LEVELS.map((level) => (
                                <button
                                  key={level.id}
                                  onClick={() =>
                                    updateGrade(
                                      student.id,
                                      'knowledge',
                                      level.id
                                    )
                                  }
                                  className={`flex-1 py-1.5 rounded-[10px] text-[10px] font-bold border-2 transition-all ${
                                    studentGrade.knowledge === level.id
                                      ? level.activeClass
                                      : 'border-transparent text-slate-500'
                                  }`}
                                >
                                  {level.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="space-y-2">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1">
                              <Users size={10} /> Thái độ
                            </label>
                            <div className="flex gap-1 bg-slate-50 p-1 rounded-[14px]">
                              {ATTITUDE_LEVELS.map((level) => (
                                <button
                                  key={level.id}
                                  onClick={() =>
                                    updateGrade(
                                      student.id,
                                      'attitude',
                                      level.id
                                    )
                                  }
                                  className={`flex-1 py-1.5 rounded-[10px] text-[10px] font-bold border-2 transition-all ${
                                    studentGrade.attitude === level.id
                                      ? level.activeClass
                                      : 'border-transparent text-slate-500'
                                  }`}
                                >
                                  {level.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                          <div className="col-span-1 space-y-1.5">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
                              Điểm số
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="10"
                              placeholder="-"
                              value={studentGrade.score || ''}
                              onChange={(e) =>
                                updateGrade(student.id, 'score', e.target.value)
                              }
                              className="w-full bg-slate-50 border-2 border-slate-100 rounded-[14px] px-3 py-2.5 text-sm font-black text-slate-700 outline-none focus:border-orange-400 text-center"
                            />
                          </div>
                          <div className="col-span-2 space-y-1.5">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
                              Ghi chú
                            </label>
                            <input
                              type="text"
                              placeholder="Nhận xét..."
                              value={studentGrade.note || ''}
                              onChange={(e) =>
                                updateGrade(student.id, 'note', e.target.value)
                              }
                              className="w-full bg-slate-50 border-2 border-slate-100 rounded-[14px] px-3 py-2.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </main>
        )}

        {/* BÁO CÁO */}
        {activeTab === 'reports' && (
          <main className="flex-1 overflow-y-auto no-scrollbar p-5 pb-24 bg-slate-50 space-y-6">
            <div className="bg-white p-6 rounded-[24px] shadow-sm border border-slate-100 text-center">
              <div className="w-16 h-16 bg-orange-100 text-orange-500 rounded-full flex items-center justify-center mx-auto mb-4">
                <Download size={32} />
              </div>
              <h2 className="text-lg font-black text-slate-800 mb-2">
                Xuất Dữ Liệu {selectedClass}
              </h2>
              <p className="text-xs text-slate-500 mb-6 leading-relaxed">
                Tải toàn bộ điểm đánh giá về máy tính định dạng Excel (CSV).
              </p>
              <button
                onClick={handleExportCSV}
                className="w-full bg-gradient-to-r from-orange-500 to-amber-500 text-white font-black py-4 rounded-[16px] shadow-lg shadow-orange-200 active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <Download size={20} /> Tải file Excel
              </button>
            </div>
          </main>
        )}

        {/* CÀI ĐẶT */}
        {activeTab === 'settings' && (
          <main className="flex-1 overflow-y-auto no-scrollbar p-5 pb-24 bg-slate-50 space-y-6">
            {/* PHẦN ĐỒNG BỘ TÀI KHOẢN (THÊM MỚI) */}
            <div className="bg-white p-5 rounded-[24px] shadow-sm border border-slate-100">
              <h2 className="font-black text-orange-700 flex items-center gap-2 mb-4">
                <Cloud size={20} /> Đồng bộ Đa thiết bị
              </h2>
              {user?.email ? (
                <div className="space-y-4 animate-in fade-in">
                  <div className="bg-emerald-50 text-emerald-700 p-3 rounded-xl text-xs font-bold flex items-center gap-2">
                    <CheckCircle2 size={16} /> Đã kết nối: {user.email}
                  </div>
                  <button
                    onClick={handleLogout}
                    className="w-full bg-slate-100 text-slate-600 font-bold py-3 rounded-xl flex items-center justify-center gap-2 active:bg-slate-200 transition-all"
                  >
                    <LogOut size={16} /> Đăng xuất tài khoản
                  </button>
                </div>
              ) : (
                <div className="space-y-4 animate-in fade-in">
                  <div className="bg-orange-50 text-orange-800 p-3 rounded-xl text-[11px] font-medium leading-relaxed">
                    Để xem cùng một Sổ Điểm trên cả Điện thoại và Máy tính, cô
                    hãy tạo 1 tài khoản nhé!
                  </div>
                  {!authMode ? (
                    <div className="flex gap-2">
                      <button
                        onClick={() => setAuthMode('login')}
                        className="flex-1 bg-orange-500 text-white font-bold py-3 rounded-xl active:bg-orange-600 transition-all"
                      >
                        Đăng nhập
                      </button>
                      <button
                        onClick={() => setAuthMode('register')}
                        className="flex-1 bg-slate-800 text-white font-bold py-3 rounded-xl active:bg-slate-700 transition-all"
                      >
                        Đăng ký mới
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={
                        authMode === 'login' ? handleLogin : handleRegister
                      }
                      className="space-y-3 animate-in fade-in zoom-in-95 duration-200"
                    >
                      <div className="relative">
                        <Mail
                          size={16}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          type="email"
                          required
                          placeholder="Nhập Email của cô..."
                          value={authEmail}
                          onChange={(e) => setAuthEmail(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3 py-3 text-sm font-bold outline-none focus:border-orange-500 transition-all"
                        />
                      </div>
                      <div className="relative">
                        <Lock
                          size={16}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          type="password"
                          required
                          minLength="6"
                          placeholder="Mật khẩu (ít nhất 6 ký tự)"
                          value={authPassword}
                          onChange={(e) => setAuthPassword(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3 py-3 text-sm font-bold outline-none focus:border-orange-500 transition-all"
                        />
                      </div>
                      {authError && (
                        <p className="text-red-500 text-xs font-bold text-center">
                          {authError}
                        </p>
                      )}
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode(null);
                            setAuthError('');
                          }}
                          className="px-4 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl transition-all"
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          disabled={isAuthLoading}
                          className="flex-1 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold py-3 rounded-xl flex justify-center items-center shadow-md shadow-orange-200 transition-all"
                        >
                          {isAuthLoading ? (
                            <RefreshCw size={18} className="animate-spin" />
                          ) : authMode === 'login' ? (
                            'Vào Sổ Điểm'
                          ) : (
                            'Tạo Tài Khoản'
                          )}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>

            <div className="bg-white p-5 rounded-[24px] shadow-sm border border-slate-100">
              <h2 className="font-black text-orange-700 flex items-center gap-2 mb-4">
                <Users size={20} /> Quản lý Lớp & Học sinh
              </h2>
              <form onSubmit={handleAddClass} className="flex gap-2 mb-6">
                <input
                  type="text"
                  placeholder="Tên lớp (VD: 3B)..."
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold outline-none focus:border-orange-500"
                />
                <button
                  type="submit"
                  className="bg-orange-500 text-white px-4 rounded-xl font-bold active:bg-orange-600"
                >
                  Thêm
                </button>
              </form>
              <div className="space-y-4">
                {classes.map((cls) => (
                  <div
                    key={cls.id}
                    className="border border-slate-100 rounded-[16px] overflow-hidden"
                  >
                    <div
                      className="bg-slate-50 p-3 flex justify-between items-center cursor-pointer"
                      onClick={() => {
                        setEditingClassStr(
                          (students[cls.id] || []).map((s) => s.name).join('\n')
                        );
                        setSelectedClass(cls.id);
                      }}
                    >
                      <div className="flex-1 flex justify-between items-center pr-4">
                        <span className="font-bold text-slate-700">
                          {cls.name}
                        </span>
                        <span className="text-xs font-bold text-orange-600 bg-orange-100 px-2 py-1 rounded-lg">
                          {(students[cls.id] || []).length} HS
                        </span>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteClass(cls.id);
                        }}
                        className="text-slate-400 hover:text-red-500 p-1 active:scale-90 transition-all relative z-10"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                    {selectedClass === cls.id && (
                      <div className="p-3 bg-white border-t border-slate-100 space-y-3 animate-in fade-in slide-in-from-top-2">
                        <p className="text-[10px] text-slate-500 font-medium leading-relaxed">
                          Dán danh sách học sinh (mỗi người 1 dòng) từ Excel vào
                          đây:
                        </p>
                        <textarea
                          rows="6"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm outline-none focus:border-orange-500 text-slate-700 leading-relaxed"
                          placeholder="Nguyễn Văn A..."
                          value={editingClassStr}
                          onChange={(e) => setEditingClassStr(e.target.value)}
                        />
                        <button
                          onClick={() => handleSaveStudents(cls.id)}
                          className="w-full bg-slate-800 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 active:bg-slate-700"
                        >
                          <Save size={16} /> Lưu danh sách
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </main>
        )}

        {/* NAV */}
        <nav className="flex-none h-[84px] bg-white/90 backdrop-blur-xl border-t border-orange-50 flex justify-around items-start pt-3 px-6 z-40 rounded-b-[40px] sm:rounded-b-[40px] pb-safe">
          <button
            onClick={() => {
              setActiveTab('lessons');
              setSelectedLesson(null);
            }}
            className={`relative flex flex-col items-center gap-1 transition-all w-16 ${
              activeTab === 'lessons' ? 'text-orange-600' : 'text-slate-300'
            }`}
          >
            <div
              className={`p-1.5 rounded-xl ${
                activeTab === 'lessons' ? 'bg-orange-50' : ''
              }`}
            >
              <BookOpen
                size={22}
                strokeWidth={activeTab === 'lessons' ? 2.5 : 2}
              />
            </div>
            <span className="text-[9px] font-black uppercase tracking-wider">
              Đánh giá
            </span>
          </button>
          <button
            onClick={() => setActiveTab('reports')}
            className={`relative flex flex-col items-center gap-1 transition-all w-16 ${
              activeTab === 'reports' ? 'text-orange-500' : 'text-slate-300'
            }`}
          >
            <div
              className={`p-1.5 rounded-xl ${
                activeTab === 'reports' ? 'bg-orange-50' : ''
              }`}
            >
              <Trophy
                size={22}
                strokeWidth={activeTab === 'reports' ? 2.5 : 2}
              />
            </div>
            <span className="text-[9px] font-black uppercase tracking-wider">
              Báo cáo
            </span>
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`relative flex flex-col items-center gap-1 transition-all w-16 ${
              activeTab === 'settings' ? 'text-slate-700' : 'text-slate-300'
            }`}
          >
            <div
              className={`p-1.5 rounded-xl ${
                activeTab === 'settings' ? 'bg-slate-100' : ''
              }`}
            >
              <Settings
                size={22}
                strokeWidth={activeTab === 'settings' ? 2.5 : 2}
              />
            </div>
            <span className="text-[9px] font-black uppercase tracking-wider">
              Lớp học
            </span>
          </button>
        </nav>

        {/* DIALOGS */}
        {confirmDialog.isOpen && (
          <div className="absolute inset-0 z-[100] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
              onClick={() =>
                setConfirmDialog({
                  isOpen: false,
                  type: '',
                  id: null,
                  message: '',
                })
              }
            ></div>
            <div className="bg-white rounded-[24px] p-6 w-full max-w-[320px] shadow-2xl relative z-10 animate-in zoom-in-95 duration-200">
              <h3 className="text-lg font-black text-slate-800 mb-2">
                Xác nhận
              </h3>
              <p className="text-sm text-slate-600 mb-6 leading-relaxed">
                {confirmDialog.message}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() =>
                    setConfirmDialog({
                      isOpen: false,
                      type: '',
                      id: null,
                      message: '',
                    })
                  }
                  className="flex-1 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl"
                >
                  Hủy
                </button>
                <button
                  onClick={executeConfirm}
                  className="flex-1 py-3 bg-red-500 text-white font-bold rounded-xl active:bg-red-600 shadow-md shadow-red-200"
                >
                  Đồng ý
                </button>
              </div>
            </div>
          </div>
        )}
        {alertDialog.isOpen && (
          <div className="absolute inset-0 z-[110] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
              onClick={() => setAlertDialog({ isOpen: false, message: '' })}
            ></div>
            <div className="bg-white rounded-[24px] p-6 w-full max-w-[320px] shadow-2xl relative z-10 animate-in zoom-in-95 text-center">
              <div className="w-12 h-12 bg-orange-100 text-orange-500 rounded-full flex items-center justify-center mx-auto mb-4">
                <MessageSquare size={24} />
              </div>
              <h3 className="text-lg font-black text-slate-800 mb-2">
                Thông báo
              </h3>
              <p className="text-sm text-slate-600 mb-6 leading-relaxed">
                {alertDialog.message}
              </p>
              <button
                onClick={() => setAlertDialog({ isOpen: false, message: '' })}
                className="w-full py-3 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold rounded-xl active:scale-95 transition-all shadow-md shadow-orange-200"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700;800;900&display=swap');
        body { font-family: 'Nunito', sans-serif; margin: 0; background-color: #0f172a; }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        input, select, textarea { font-size: 16px !important; } 
      `}</style>
    </div>
  );
};

export default App;
