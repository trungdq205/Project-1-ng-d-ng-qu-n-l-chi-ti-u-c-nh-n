import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Trash2,
  Calendar,
  FileText,
  Search,
  X,
  Mic,
  MicOff,
  Sparkles,
  CheckCircle2,
  Banknote,
  Gift,
  Utensils,
  Home,
  Car,
  ShoppingBag,
  HeartPulse,
  GraduationCap,
  Gamepad2,
  Dumbbell,
  Users,
  HeartHandshake,
  PawPrint,
  Receipt,
  MoreHorizontal,
  Tag
} from 'lucide-react';
import { getExpenseColor } from './colors';
import { getTranslation, formatCurrency } from './utils';
import { parseVoiceTransaction, parseVoiceAudio } from './voiceParser';

const getCategoryIcon = (name) => {
  const map = {
    'Lương': Banknote,
    'Tiền thưởng': Gift,
    'Ăn uống': Utensils,
    'Nhà ở và sinh hoạt': Home,
    'Di chuyển và phương tiện': Car,
    'Di chuyển': Car,
    'Mua sắm': ShoppingBag,
    'Sức khỏe và y tế': HeartPulse,
    'Giáo dục và phát triển bản thân': GraduationCap,
    'Giải trí': Gamepad2,
    'Thể thao': Dumbbell,
    'Gia đình và con cái': Users,
    'Xã hội và quan hệ': HeartHandshake,
    'Thú cưng': PawPrint,
    'Hóa đơn và dịch vụ định kỳ': Receipt,
    'Hóa đơn': Receipt,
    'Chi phí phát sinh khác': MoreHorizontal,
  };
  return map[name] || Tag;
};

const Transactions = ({ onTransactionAdded, language = 'vi', currency = 'VND' }) => {
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  
  // States cho form thêm mới
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');

  // States cho tìm kiếm & lọc khoảng ngày
  const [searchQuery, setSearchQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // States cho nhập bằng giọng nói
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isParsingVoice, setIsParsingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceText, setVoiceText] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [autoSaveVoice, setAutoSaveVoice] = useState(true);
  const [voiceBanner, setVoiceBanner] = useState(null);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioContextRef = useRef(null);
  const timerRef = useRef(null);
  const volumeIntervalRef = useRef(null);
  const peakRmsRef = useRef(0);
  const recordingStartTimeRef = useRef(0);
  const cancelRecordingRef = useRef(false);
  const autoSaveRef = useRef(true);
  const categoriesRef = useRef([]);

  useEffect(() => {
    autoSaveRef.current = autoSaveVoice;
  }, [autoSaveVoice]);

  useEffect(() => {
    categoriesRef.current = categories;
  }, [categories]);

  const cleanupAudioResources = (cancel = false) => {
    cancelRecordingRef.current = cancel;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (volumeIntervalRef.current) {
      clearInterval(volumeIntervalRef.current);
      volumeIntervalRef.current = null;
    }
    if (audioContextRef.current) {
      try { audioContextRef.current.close(); } catch { /* ignore */ }
      audioContextRef.current = null;
    }
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* ignore */ }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch { /* ignore */ }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => cleanupAudioResources(true);
  }, []);

  const currencySymbol = currency;

  const toLocalYMD = (dateVal) => {
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const filteredTransactions = transactions.filter((t) => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const catMatch = (t.category_name || '').toLowerCase().includes(q);
      const descMatch = (t.description || '').toLowerCase().includes(q);
      if (!catMatch && !descMatch) return false;
    }
    const txDate = toLocalYMD(t.date);
    if (fromDate && txDate < fromDate) return false;
    if (toDate && txDate > toDate) return false;
    return true;
  });

  const hasActiveFilter = searchQuery.trim() !== '' || fromDate !== '' || toDate !== '';

  const fetchTransactions = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('http://localhost:5000/api/transactions', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setTransactions(data);
      }
    } catch (error) {
      console.error('Lỗi tải giao dịch:', error);
    }
  };

  const fetchCategories = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('http://localhost:5000/api/categories', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setCategories(data);
        if (data.length > 0) setCategoryId(data[0].id);
      }
    } catch (error) {
      console.error('Lỗi tải danh mục:', error);
    }
  };

  useEffect(() => {
    fetchTransactions();
    fetchCategories();
  }, []);

  const handleDelete = async (id) => {
    if (!window.confirm(getTranslation('deleteConfirm'))) return;
    
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`http://localhost:5000/api/transactions/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (res.ok) {
        fetchTransactions();
        if (onTransactionAdded) onTransactionAdded();
      }
    } catch (error) {
      console.error('Lỗi xóa giao dịch:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!amount || !categoryId || !date) return alert(getTranslation('alertFillAll'));
    
    setIsLoading(true);
    try {
      const token = localStorage.getItem('token');
      
      // Nếu tiền tệ là USD, người dùng nhập USD -> quy đổi sang VND để lưu trữ
      const finalAmount = currencySymbol === 'USD' ? Number(amount) * 26000 : Number(amount);

      const res = await fetch('http://localhost:5000/api/transactions', {
        method: 'POST',
        headers: { 
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          category_id: categoryId,
          amount: finalAmount,
          date,
          description
        })
      });

      if (res.ok) {
        setIsModalOpen(false);
        setAmount('');
        setDescription('');
        fetchTransactions();
        if (onTransactionAdded) onTransactionAdded(date); // Gọi callback để refresh Dashboard và nhảy tới tháng tương ứng
      } else {
        alert(getTranslation('alertAddFail'));
      }
    } catch (error) {
      console.error('Lỗi thêm giao dịch:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveOrPreviewParsed = async (parsed, fallbackText, shouldAutoSave) => {
    // Chặn dữ liệu rác: nếu không phải giao dịch tài chính hợp lệ -> từ chối, không lưu & không mở form
    if (!parsed || !parsed.is_valid_transaction || !parsed.amount || parsed.amount <= 0 || !parsed.category_id) {
      setVoiceError(
        parsed?.reject_reason ||
          (language === 'vi'
            ? 'Không nhận diện được giao dịch thu/chi hợp lệ. Vui lòng nói rõ số tiền và nội dung chi tiêu/thu nhập.'
            : 'No valid income/expense detected. Please state a clear amount and description.')
      );
      return;
    }

    // Chỉ tự động lưu khi độ tin cậy cao (>= 0.8); nếu không chắc chắn thì mở form xem trước cho người dùng xác nhận
    const isHighConfidence = (parsed.confidence ?? 0.9) >= 0.8;

    if (shouldAutoSave && isHighConfidence) {
      const token = localStorage.getItem('token');
      const res = await fetch('http://localhost:5000/api/transactions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          category_id: parsed.category_id,
          amount: parsed.amount,
          date: parsed.date,
          description: parsed.description
        })
      });

      if (res.ok) {
        const data = await res.json();
        setIsVoiceModalOpen(false);
        setVoiceText('');
        setVoiceBanner({
          id: data.transactionId,
          category_name: parsed.category_name,
          type: parsed.type,
          amount: parsed.amount,
          date: parsed.date,
          description: parsed.description
        });
        fetchTransactions();
        if (onTransactionAdded) onTransactionAdded(parsed.date);
        return;
      }
    }

    // Mở form đã điền sẵn để người dùng kiểm tra và xác nhận
    setCategoryId(parsed.category_id);
    const displayAmt = currencySymbol === 'USD' ? Math.round((parsed.amount / 26000) * 100) / 100 : parsed.amount;
    setAmount(String(displayAmt));
    if (parsed.date) setDate(parsed.date);
    setDescription(parsed.description || fallbackText);

    setIsVoiceModalOpen(false);
    setIsModalOpen(true);
  };

  const processVoiceText = async (rawText, shouldAutoSave = autoSaveRef.current) => {
    const trimmed = (rawText || '').trim();
    if (!trimmed) {
      setVoiceError(language === 'vi' ? 'Vui lòng nói hoặc nhập nội dung thu/chi.' : 'Please speak or enter a transaction.');
      return;
    }

    setIsParsingVoice(true);
    setVoiceError('');
    try {
      const parsed = await parseVoiceTransaction(trimmed, categoriesRef.current);
      await saveOrPreviewParsed(parsed, trimmed, shouldAutoSave);
    } catch (err) {
      setVoiceError(err.message || 'Không thể phân tích giọng nói.');
    } finally {
      setIsParsingVoice(false);
    }
  };

  const startMediaRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError(
        language === 'vi'
          ? 'Trình duyệt không hỗ trợ ghi âm Micro. Vui lòng nhập câu vào ô bên dưới.'
          : 'Browser does not support audio recording.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      cancelRecordingRef.current = false;
      peakRmsRef.current = 0;
      recordingStartTimeRef.current = Date.now();

      // Theo dõi âm lượng thực tế (RMS) để phát hiện im lặng tuyệt đối trước khi gọi AI
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.fftSize);
          audioContextRef.current = ctx;

          volumeIntervalRef.current = setInterval(() => {
            analyser.getByteTimeDomainData(dataArray);
            let sumSquares = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const norm = (dataArray[i] - 128) / 128;
              sumSquares += norm * norm;
            }
            const rms = Math.sqrt(sumSquares / dataArray.length);
            if (rms > peakRmsRef.current) peakRmsRef.current = rms;
          }, 80);
        }
      } catch {
        // Bỏ qua nếu trình duyệt hạn chế AudioContext
      }

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
      const chunks = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        if (volumeIntervalRef.current) {
          clearInterval(volumeIntervalRef.current);
          volumeIntervalRef.current = null;
        }
        if (audioContextRef.current) {
          try { audioContextRef.current.close(); } catch { /* ignore */ }
          audioContextRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setIsListening(false);

        // Nếu người dùng bấm Hủy/Đóng thì bỏ qua luôn
        if (cancelRecordingRef.current) return;

        const durationMs = Date.now() - recordingStartTimeRef.current;
        if (durationMs < 600) {
          setVoiceError(language === 'vi' ? 'Đoạn thu âm quá ngắn. Vui lòng nói rõ câu thu/chi.' : 'Recording too short.');
          return;
        }

        // Chặn im lặng ngay ở client nếu có AudioContext đo được peakRms quá nhỏ
        if (peakRmsRef.current > 0 && peakRmsRef.current < 0.015) {
          setVoiceError(
            language === 'vi'
              ? 'Không phát hiện giọng nói (micro im lặng hoặc âm lượng quá nhỏ). Không có dữ liệu nào được lưu.'
              : 'No speech detected (silence). Nothing was saved.'
          );
          return;
        }

        if (chunks.length === 0) return;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 800) return;

        setIsParsingVoice(true);
        setVoiceError('');
        try {
          const base64Audio = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = String(reader.result || '');
              resolve(result.split(',')[1] || '');
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });

          const parsed = await parseVoiceAudio(base64Audio, blob.type, categoriesRef.current);
          if (parsed.transcript) setVoiceText(parsed.transcript);
          await saveOrPreviewParsed(parsed, parsed.transcript || '', autoSaveRef.current);
        } catch (err) {
          console.error('Lỗi phân tích audio:', err);
          setVoiceError(err.message || 'Không thể phân tích đoạn ghi âm. Hãy thử nói lại hoặc nhập văn bản.');
        } finally {
          setIsParsingVoice(false);
        }
      };

      mediaRecorderRef.current = recorder;
      setVoiceError('');
      setRecordingSeconds(0);
      setIsListening(true);
      recorder.start();

      timerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setIsListening(false);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setVoiceError(language === 'vi' ? 'Vui lòng cấp quyền Micro cho trình duyệt để ghi âm.' : 'Microphone permission denied.');
      } else {
        setVoiceError(language === 'vi' ? `Không mở được Micro: ${err.message}` : `Microphone error: ${err.message}`);
      }
    }
  };

  const startListening = () => {
    // Ưu tiên ghi âm bằng MediaRecorder + Gemini Audio (chạy ổn định trên Brave, Edge, Chrome, Firefox)
    if (import.meta.env.VITE_GEMINI_API_KEY && navigator.mediaDevices?.getUserMedia) {
      startMediaRecording();
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError(
        language === 'vi'
          ? 'Trình duyệt chưa hỗ trợ nhận diện giọng nói trực tiếp. Hãy nhập câu vào ô bên dưới.'
          : 'Your browser does not support speech recognition. Please type below.'
      );
      return;
    }

    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* ignore */ }
    }

    setVoiceError('');
    let capturedText = '';
    const recognition = new SpeechRecognition();
    recognition.lang = language === 'vi' ? 'vi-VN' : 'en-US';
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      let full = '';
      for (let i = 0; i < event.results.length; i++) {
        full += event.results[i][0].transcript;
      }
      capturedText = full.trim();
      setVoiceText(capturedText);
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === 'not-allowed') {
        setVoiceError(language === 'vi' ? 'Vui lòng cấp quyền Micro cho trình duyệt để sử dụng tính năng này.' : 'Microphone permission denied.');
      } else if (event.error === 'network') {
        setVoiceError(
          language === 'vi'
            ? 'Trình duyệt (ví dụ Brave) đang chặn máy chủ giọng nói của Google. Hãy cấu hình VITE_GEMINI_API_KEY trong file .env để ghi âm trực tiếp, hoặc nhập câu vào ô bên dưới.'
            : 'Browser blocked online speech service (network error). Configure VITE_GEMINI_API_KEY or type below.'
        );
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setVoiceError(`Lỗi nhận diện giọng nói: ${event.error}`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      if (capturedText && autoSaveRef.current) {
        processVoiceText(capturedText, true);
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopListening = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch { /* ignore */ }
    }
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* ignore */ }
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsListening(false);
  };

  const openVoiceModal = () => {
    setVoiceText('');
    setVoiceError('');
    setRecordingSeconds(0);
    setIsVoiceModalOpen(true);
    setTimeout(() => startListening(), 150);
  };

  const closeVoiceModal = () => {
    cleanupAudioResources(true);
    setIsListening(false);
    setIsVoiceModalOpen(false);
  };

  const handleUndoVoiceTx = async (txId) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`http://localhost:5000/api/transactions/${txId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setVoiceBanner(null);
        fetchTransactions();
        if (onTransactionAdded) onTransactionAdded();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="transactions-container animate-fade-in-up" style={{ padding: '0 20px', paddingBottom: '40px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 600 }}>{getTranslation('historyTitle')}</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={openVoiceModal}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'linear-gradient(135deg, #8b5cf6 0%, #6366f1 100%)',
              color: 'white',
              border: 'none',
              padding: '10px 16px',
              borderRadius: '8px',
              fontWeight: 500,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(139, 92, 246, 0.3)'
            }}
          >
            <Mic size={18} /> {language === 'vi' ? 'Ghi bằng giọng nói' : 'Voice Entry'}
          </button>
          <button 
            onClick={() => setIsModalOpen(true)}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--accent-blue)', color: 'white', border: 'none', padding: '10px 16px', borderRadius: '8px', fontWeight: 500, cursor: 'pointer', boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)' }}
          >
            <Plus size={18} /> {getTranslation('addButton')}
          </button>
        </div>
      </div>

      {/* Banner thông báo vừa tự động thêm bằng giọng nói */}
      {voiceBanner && (
        <div
          className="glass-card"
          style={{
            padding: '12px 18px',
            marginBottom: '16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.3)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-dark)', fontSize: '0.92rem' }}>
            <CheckCircle2 size={20} color="#10b981" />
            <span>
              {language === 'vi' ? 'Đã tự động ghi nhận:' : 'Auto-added:'}{' '}
              <strong>{voiceBanner.category_name}</strong>{' '}
              ({voiceBanner.type === 'income' ? '+' : '-'}{formatCurrency(voiceBanner.amount, currency, language)})
              {' • '}
              {new Date(voiceBanner.date).toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-US')}
              {voiceBanner.description ? ` • "${voiceBanner.description}"` : ''}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={() => handleUndoVoiceTx(voiceBanner.id)}
              style={{
                padding: '5px 10px',
                borderRadius: '8px',
                border: '1px solid rgba(244, 63, 94, 0.35)',
                background: 'rgba(244, 63, 94, 0.08)',
                color: '#f43f5e',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              {language === 'vi' ? 'Hoàn tác' : 'Undo'}
            </button>
            <button
              type="button"
              onClick={() => setVoiceBanner(null)}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer', display: 'flex' }}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Thanh tìm kiếm & lọc từ ngày đến ngày */}
      <div className="glass-card" style={{ padding: '14px 18px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 200px', minWidth: '180px' }}>
          <Search size={16} color="var(--text-light)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={language === 'vi' ? 'Tìm theo danh mục hoặc chi tiết...' : 'Search by category or details...'}
            style={{
              width: '100%',
              padding: '9px 12px 9px 36px',
              borderRadius: '10px',
              border: '1px solid var(--input-border)',
              background: 'var(--input-bg)',
              color: 'var(--text-dark)',
              fontSize: '0.9rem',
              outline: 'none'
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-light)', fontWeight: 500 }}>
            {language === 'vi' ? 'Từ ngày:' : 'From:'}
          </span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            style={{
              padding: '8px 10px',
              borderRadius: '10px',
              border: '1px solid var(--input-border)',
              background: 'var(--input-bg)',
              color: 'var(--text-dark)',
              fontSize: '0.88rem',
              outline: 'none'
            }}
          />
          <span style={{ fontSize: '0.85rem', color: 'var(--text-light)', fontWeight: 500 }}>
            {language === 'vi' ? 'Đến ngày:' : 'To:'}
          </span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            style={{
              padding: '8px 10px',
              borderRadius: '10px',
              border: '1px solid var(--input-border)',
              background: 'var(--input-bg)',
              color: 'var(--text-dark)',
              fontSize: '0.88rem',
              outline: 'none'
            }}
          />
        </div>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={() => { setSearchQuery(''); setFromDate(''); setToDate(''); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '8px 12px',
              borderRadius: '10px',
              border: '1px solid rgba(244, 63, 94, 0.3)',
              background: 'rgba(244, 63, 94, 0.08)',
              color: '#f43f5e',
              fontSize: '0.85rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <X size={15} /> {language === 'vi' ? 'Xóa lọc' : 'Clear'}
          </button>
        )}
      </div>

      <div className="glass-card" style={{ padding: '0', overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.05)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '15px 20px', color: 'var(--text-secondary)', fontWeight: 500, fontSize: '0.9rem' }}>{getTranslation('dateHeader')}</th>
                <th style={{ padding: '15px 20px', color: 'var(--text-secondary)', fontWeight: 500, fontSize: '0.9rem' }}>{getTranslation('categoryHeader')}</th>
                <th style={{ padding: '15px 20px', color: 'var(--text-secondary)', fontWeight: 500, fontSize: '0.9rem' }}>{getTranslation('detailsHeader')}</th>
                <th style={{ padding: '15px 20px', color: 'var(--text-secondary)', fontWeight: 500, fontSize: '0.9rem', textAlign: 'right' }}>{getTranslation('amountHeader')}</th>
                <th style={{ padding: '15px 20px', color: 'var(--text-secondary)', fontWeight: 500, fontSize: '0.9rem', textAlign: 'center' }}>{getTranslation('actionHeader')}</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    {hasActiveFilter ? (language === 'vi' ? 'Không tìm thấy giao dịch phù hợp' : 'No matching transactions found') : getTranslation('noTransactions')}
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((t) => (
                  <tr key={t.id} style={{ borderBottom: '1px solid var(--border-color)', transition: 'background 0.2s' }} className="table-row-hover">
                    <td style={{ padding: '15px 20px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.95rem' }}>
                        <Calendar size={16} color="var(--text-secondary)" />
                        {new Date(t.date).toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-US')}
                      </div>
                    </td>
                    <td style={{ padding: '15px 20px' }}>
                      {(() => {
                        const badgeColor = t.type === 'expense' ? getExpenseColor(t.category_name) : t.color;
                        return (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: `${badgeColor}20`, color: badgeColor, padding: '4px 10px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 500 }}>
                            <div style={{width: '8px', height: '8px', borderRadius: '50%', background: badgeColor}}></div>
                            {t.category_name}
                          </div>
                        );
                      })()}
                    </td>
                    <td style={{ padding: '15px 20px', color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
                       {t.description || '-'}
                    </td>
                    <td style={{ padding: '15px 20px', textAlign: 'right', fontWeight: 600, color: t.type === 'income' ? '#10b981' : '#f43f5e' }}>
                      {t.type === 'income' ? '+' : '-'}{formatCurrency(t.amount)}
                    </td>
                    <td style={{ padding: '15px 20px', textAlign: 'center' }}>
                      <button onClick={() => handleDelete(t.id)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '5px', borderRadius: '4px' }} className="btn-hover-bg">
                        <Trash2 size={18} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Thêm Giao Dịch */}
      {isModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', padding: '28px', background: 'var(--secondary-bg)', animation: 'scaleUp 0.3s ease' }}>
            <h3 style={{ marginTop: 0, marginBottom: '18px', fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-dark)' }}>{getTranslation('addTransaction')}</h3>
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              <div>
                <label style={{ display: 'block', marginBottom: '10px', fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{getTranslation('category')}</label>
                
                {/* Phần 1: Thu nhập */}
                <div style={{ marginBottom: '14px' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981' }} />
                    {getTranslation('income')} ({getTranslation('thu')})
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: '10px' }}>
                    {categories.filter(c => c.type === 'income').map((c) => {
                      const IconComp = getCategoryIcon(c.name);
                      const isSelected = String(categoryId) === String(c.id);
                      const catColor = c.color || '#10b981';
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setCategoryId(c.id)}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'flex-start',
                            gap: '8px',
                            padding: '10px 6px',
                            borderRadius: '14px',
                            cursor: 'pointer',
                            border: isSelected ? `2px solid ${catColor}` : '1px solid var(--input-border)',
                            background: isSelected ? `${catColor}18` : 'var(--input-bg)',
                            boxShadow: isSelected ? `0 4px 12px ${catColor}25` : 'none',
                            transition: 'all 0.18s ease'
                          }}
                        >
                          <div style={{
                            width: '42px',
                            height: '42px',
                            borderRadius: '12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: isSelected ? catColor : `${catColor}20`,
                            color: isSelected ? 'white' : catColor,
                            transition: 'all 0.18s ease'
                          }}>
                            <IconComp size={22} />
                          </div>
                          <span style={{
                            fontSize: '0.78rem',
                            fontWeight: isSelected ? 700 : 500,
                            color: 'var(--text-dark)',
                            textAlign: 'center',
                            lineHeight: 1.25,
                            wordBreak: 'break-word'
                          }}>
                            {c.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Phần 2: Chi tiêu */}
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#f43f5e', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#f43f5e' }} />
                    {getTranslation('expense')} ({getTranslation('chi')})
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: '10px' }}>
                    {categories.filter(c => c.type === 'expense').map((c, idx) => {
                      const IconComp = getCategoryIcon(c.name);
                      const isSelected = String(categoryId) === String(c.id);
                      const catColor = getExpenseColor(c.name, idx);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setCategoryId(c.id)}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'flex-start',
                            gap: '8px',
                            padding: '10px 6px',
                            borderRadius: '14px',
                            cursor: 'pointer',
                            border: isSelected ? `2px solid ${catColor}` : '1px solid var(--input-border)',
                            background: isSelected ? `${catColor}18` : 'var(--input-bg)',
                            boxShadow: isSelected ? `0 4px 12px ${catColor}25` : 'none',
                            transition: 'all 0.18s ease'
                          }}
                        >
                          <div style={{
                            width: '42px',
                            height: '42px',
                            borderRadius: '12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: isSelected ? catColor : `${catColor}20`,
                            color: isSelected ? 'white' : catColor,
                            transition: 'all 0.18s ease'
                          }}>
                            <IconComp size={22} />
                          </div>
                          <span style={{
                            fontSize: '0.78rem',
                            fontWeight: isSelected ? 700 : 500,
                            color: 'var(--text-dark)',
                            textAlign: 'center',
                            lineHeight: 1.25,
                            wordBreak: 'break-word'
                          }}>
                            {c.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  {getTranslation('amountLabel')} ({currencySymbol === 'USD' ? 'USD' : 'VNĐ'})
                </label>
                <input 
                  type="number" 
                  required
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={currencySymbol === 'USD' ? 'e.g. 50' : 'e.g. 50000'}
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{getTranslation('date')}</label>
                <input 
                  type="date" 
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{getTranslation('description')}</label>
                <div style={{ position: 'relative' }}>
                  <FileText size={16} color="var(--text-secondary)" style={{ position: 'absolute', left: '10px', top: '12px' }} />
                  <input 
                    type="text" 
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={getTranslation('notePlaceholder')}
                    style={{ width: '100%', padding: '10px 10px 10px 35px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button 
                  type="button" 
                  onClick={() => setIsModalOpen(false)}
                  style={{ flex: 1, padding: '10px', borderRadius: '8px', background: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-primary)', fontWeight: 500, cursor: 'pointer' }}
                >
                  {getTranslation('cancelBtn')}
                </button>
                <button 
                  type="submit" 
                  disabled={isLoading}
                  style={{ flex: 1, padding: '10px', borderRadius: '8px', background: 'var(--accent-blue)', color: 'white', border: 'none', fontWeight: 500, cursor: isLoading ? 'not-allowed' : 'pointer' }}
                >
                  {isLoading ? getTranslation('loadingSaveTx') : getTranslation('saveTxBtn')}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Modal Ghi Thu/Chi Bằng Giọng Nói */}
      {isVoiceModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '520px', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'linear-gradient(135deg, #8b5cf6, #6366f1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                  <Sparkles size={18} />
                </div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                  {language === 'vi' ? 'Ghi thu chi bằng giọng nói' : 'Voice Transaction Entry'}
                </h3>
              </div>
              <button onClick={closeVoiceModal} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            {/* Nút Micro trung tâm */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '16px 0', gap: '12px' }}>
              <button
                type="button"
                onClick={isListening ? stopListening : startListening}
                className={isListening ? 'mic-listening' : ''}
                style={{
                  width: '74px',
                  height: '74px',
                  borderRadius: '50%',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'white',
                  background: isListening
                    ? 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)'
                    : 'linear-gradient(135deg, #8b5cf6 0%, #6366f1 100%)',
                  transition: 'transform 0.2s'
                }}
              >
                {isListening ? <MicOff size={30} /> : <Mic size={30} />}
              </button>
              <div style={{ fontSize: '0.9rem', fontWeight: 600, color: isListening ? '#f43f5e' : 'var(--text-light)', textAlign: 'center' }}>
                {isParsingVoice
                  ? (language === 'vi' ? 'Đang nghe, phân tích & lưu giao dịch...' : 'Processing & saving...')
                  : isListening
                  ? (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording'
                      ? (language === 'vi'
                          ? `Đang thu âm (00:${String(recordingSeconds).padStart(2, '0')}) — Bấm nút Micro để dừng & xử lý`
                          : `Recording (00:${String(recordingSeconds).padStart(2, '0')}) — Tap Mic to stop`)
                      : (language === 'vi' ? 'Đang lắng nghe... (Nói xong hệ thống sẽ tự xử lý)' : 'Listening...'))
                  : (language === 'vi' ? 'Bấm vào Micro để nói (hoặc nhập câu bên dưới)' : 'Tap Mic to speak (or type below)')}
              </div>
            </div>

            {/* Ô hiển thị / chỉnh sửa nội dung đã nói */}
            <div style={{ marginBottom: '12px' }}>
              <textarea
                rows={3}
                value={voiceText}
                onChange={(e) => setVoiceText(e.target.value)}
                placeholder={language === 'vi' ? 'VD: Hôm nay tôi tiêu hết 300k cho ăn uống với bạn bè' : 'e.g. Spent 20 dollars for dinner with friends today'}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  border: '1px solid var(--input-border)',
                  background: 'var(--input-bg)',
                  color: 'var(--text-dark)',
                  fontSize: '0.95rem',
                  resize: 'vertical',
                  outline: 'none'
                }}
              />
            </div>

            {/* Gợi ý mẫu câu bấm thử nhanh */}
            <div style={{ marginBottom: '14px' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', marginBottom: '6px' }}>
                {language === 'vi' ? 'Câu mẫu (bấm để thử nhanh):' : 'Sample phrases:'}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {[
                  'Hôm nay tôi tiêu hết 300k cho ăn uống với bạn bè',
                  'Hôm qua đổ xăng hết 70 nghìn',
                  'Sáng nay nhận lương 25 triệu'
                ].map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setVoiceText(sample)}
                    style={{
                      fontSize: '0.76rem',
                      padding: '5px 10px',
                      borderRadius: '99px',
                      border: '1px solid var(--input-border)',
                      background: 'var(--input-bg)',
                      color: 'var(--text-dark)',
                      cursor: 'pointer'
                    }}
                  >
                    "{sample}"
                  </button>
                ))}
              </div>
            </div>

            {/* Tùy chọn Tự động lưu */}
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem', color: 'var(--text-dark)', marginBottom: '14px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={autoSaveVoice}
                onChange={(e) => setAutoSaveVoice(e.target.checked)}
              />
              <span>
                {language === 'vi'
                  ? 'Tự động thêm vào lịch sử ngay khi nhận diện đủ thông tin'
                  : 'Automatically save transaction once parsed'}
              </span>
            </label>

            {voiceError && (
              <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(244,63,94,0.1)', color: '#f43f5e', fontSize: '0.85rem', marginBottom: '14px' }}>
                {voiceError}
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={closeVoiceModal}
                style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}
              >
                {getTranslation('cancelBtn')}
              </button>
              <button
                type="button"
                disabled={isParsingVoice || !voiceText.trim()}
                onClick={() => processVoiceText(voiceText, autoSaveVoice)}
                style={{
                  padding: '10px 20px',
                  borderRadius: '10px',
                  border: 'none',
                  background: isParsingVoice || !voiceText.trim() ? '#94a3b8' : 'var(--accent-blue)',
                  color: 'white',
                  fontWeight: 600,
                  cursor: isParsingVoice || !voiceText.trim() ? 'not-allowed' : 'pointer'
                }}
              >
                {isParsingVoice
                  ? (language === 'vi' ? 'Đang xử lý...' : 'Processing...')
                  : autoSaveVoice
                  ? (language === 'vi' ? 'Phân tích & Tự động thêm' : 'Parse & Auto-Add')
                  : (language === 'vi' ? 'Phân tích & Xem trước' : 'Parse & Preview')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Transactions;
