import React, { useState, useRef, useEffect } from 'react';
import { Bot, Send, X, MessageSquareText, Maximize2, Minimize2 } from 'lucide-react';
import { apiUrl } from './apiConfig';

const DEFAULT_SIZE = { width: 380, height: 500 };
const EXPANDED_SIZE = { width: 600, height: 680 };
const MIN_WIDTH = 300;
const MAX_WIDTH = 720;
const MIN_HEIGHT = 340;
const MAX_HEIGHT = 780;

const clampSize = (width, height) => {
  const maxW = typeof window !== 'undefined' ? Math.min(MAX_WIDTH, window.innerWidth - 64) : MAX_WIDTH;
  const maxH = typeof window !== 'undefined' ? Math.min(MAX_HEIGHT, window.innerHeight - 64) : MAX_HEIGHT;
  return {
    width: Math.max(MIN_WIDTH, Math.min(width, Math.max(MIN_WIDTH, maxW))),
    height: Math.max(MIN_HEIGHT, Math.min(height, Math.max(MIN_HEIGHT, maxH))),
  };
};

const FinBot = ({ selectedMonth }) => {
  const [isOpen, setIsOpen] = useState(true);
  const [size, setSize] = useState(() => {
    try {
      const saved = localStorage.getItem('finbot_size');
      if (saved) {
        const parsed = JSON.parse(saved);
        return clampSize(parsed.width || DEFAULT_SIZE.width, parsed.height || DEFAULT_SIZE.height);
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SIZE;
  });
  const [isResizing, setIsResizing] = useState(false);
  const [messages, setMessages] = useState([
    { role: 'model', text: 'Chào bạn, mình là FinBot! Mình đã đọc các số liệu mới nhất của bạn trong tháng này. Mình có thể giúp gì cho bạn hôm nay?' },
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem('finbot_size', JSON.stringify(size));
    } catch {
      // ignore storage errors
    }
  }, [size]);

  useEffect(() => {
    const handleWindowResize = () => {
      setSize(prev => clampSize(prev.width, prev.height));
    };
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, []);

  const startResize = (direction) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = size.width;
    const startHeight = size.height;
    setIsResizing(true);

    const onPointerMove = (moveEvent) => {
      const deltaX = startX - moveEvent.clientX;
      const deltaY = startY - moveEvent.clientY;
      const nextWidth = direction.includes('w') ? startWidth + deltaX : startWidth;
      const nextHeight = direction.includes('n') ? startHeight + deltaY : startHeight;
      setSize(clampSize(nextWidth, nextHeight));
    };

    const onPointerUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const isExpanded = size.width >= EXPANDED_SIZE.width - 40 || size.height >= EXPANDED_SIZE.height - 40;
  const toggleExpand = () => {
    if (isExpanded) {
      setSize(clampSize(DEFAULT_SIZE.width, DEFAULT_SIZE.height));
    } else {
      setSize(clampSize(EXPANDED_SIZE.width, EXPANDED_SIZE.height));
    }
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const handleSend = async () => {
    if (!inputValue.trim()) return;

    const userMessage = inputValue.trim();
    const nextHistory = [...messages, { role: 'user', text: userMessage }];
    setMessages(nextHistory);
    setInputValue('');
    setIsLoading(true);

    try {
      const token = localStorage.getItem('token');
      const [yearStr, monthStr] = (selectedMonth || '').split('-');
      const res = await fetch(apiUrl('/ai/chat'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messages: nextHistory,
          month: monthStr ? parseInt(monthStr, 10) : undefined,
          year: yearStr ? parseInt(yearStr, 10) : undefined
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Lỗi kết nối FinBot Backend Proxy');
      }

      if (data?.reply) {
        setMessages(prev => [...prev, { role: 'model', text: data.reply }]);
      }
    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, { 
        role: 'model', 
        text: `Bot báo lỗi: ${error.message}` 
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleSend();
    }
  };

  if (!isOpen) {
    return (
      <div className="finbot-container">
        <button className="chat-toggle-btn" onClick={() => setIsOpen(true)}>
          <MessageSquareText size={28} />
        </button>
      </div>
    );
  }

  return (
    <div className="finbot-container">
      <div
        className="chat-window"
        style={{
          width: `${size.width}px`,
          height: `${size.height}px`,
          userSelect: isResizing ? 'none' : 'auto',
          transition: isResizing ? 'none' : 'width 0.15s ease, height 0.15s ease',
        }}
      >
        {/* Resize handles (góc trên trái, cạnh trái, cạnh trên) */}
        <div
          onPointerDown={startResize('nw')}
          title="Kéo để phóng to / thu nhỏ"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '18px',
            height: '18px',
            cursor: 'nwse-resize',
            zIndex: 20,
          }}
        />
        <div
          onPointerDown={startResize('w')}
          title="Kéo để chỉnh chiều rộng"
          style={{
            position: 'absolute',
            top: '18px',
            bottom: 0,
            left: 0,
            width: '8px',
            cursor: 'ew-resize',
            zIndex: 15,
          }}
        />
        <div
          onPointerDown={startResize('n')}
          title="Kéo để chỉnh chiều cao"
          style={{
            position: 'absolute',
            top: 0,
            left: '18px',
            right: 0,
            height: '8px',
            cursor: 'ns-resize',
            zIndex: 15,
          }}
        />

        <div className="chat-header" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ background: 'linear-gradient(135deg, #38bdf8, #3b82f6)', width: '32px', height: '32px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                 <Bot size={18} color="white" />
              </div>
              <span>FinBot Assistant</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={toggleExpand}
              title={isExpanded ? 'Thu nhỏ khung chat' : 'Phóng to khung chat'}
              style={{ color: '#cbd5e1', display: 'flex', alignItems: 'center', padding: '4px' }}
            >
              {isExpanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
            <button
              onClick={() => setIsOpen(false)}
              title="Đóng"
              style={{ color: '#cbd5e1', display: 'flex', alignItems: 'center', padding: '4px' }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="chat-body scrollbar-hide" ref={scrollRef}>
          <div style={{ alignSelf: 'center', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '8px' }}>Hôm nay</div>
          
          {messages.map((msg, idx) => (
            <div 
              key={idx} 
              className={`bubble ${msg.role === 'model' ? 'bot' : 'user'}`} 
              style={msg.role === 'model' ? {whiteSpace: 'pre-line'} : {}}
            >
              <div dangerouslySetInnerHTML={{ __html: msg.text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') }} />
            </div>
          ))}

          {isLoading && (
            <div className="bubble bot" style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b' }}>
              Đang phân tích...
            </div>
          )}
        </div>

        <div className="chat-input-area">
          <input 
            type="text" 
            className="chat-input" 
            placeholder="Hỏi FinBot về tình hình tài chính..." 
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
          />
          <button 
            onClick={handleSend}
            disabled={isLoading}
            style={{ 
              color: isLoading ? '#94a3b8' : '#3b82f6', 
              background: '#eff6ff', 
              padding: '10px', 
              borderRadius: '50%', 
              display: 'flex',
              cursor: isLoading ? 'not-allowed' : 'pointer'
            }}
          >
              <Send size={18} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default FinBot;
