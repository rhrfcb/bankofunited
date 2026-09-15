import { useEffect, useState } from 'react';
import { Bell, X, ChevronRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export interface NotificationData {
  id: string;
  title: string;
  message: string;
  priority: string;
  created_at: string;
}

interface NotificationPopupProps {
  customerPhone: string;
}

export default function NotificationPopup({ customerPhone }: NotificationPopupProps) {
  const [current, setCurrent] = useState<NotificationData | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [showDetail, setShowDetail] = useState(false);

  useEffect(() => {
    const loadInitial = async () => {
      const { data } = await supabase
        .from('notifications')
        .select('id, title, message, priority, created_at')
        .or(`target.eq.all,target.eq.specific,target_phone.eq.${customerPhone}`)
        .order('created_at', { ascending: false })
        .limit(10);
      if (data && data.length > 0) {
        const undismissed = data.find((n) => !dismissed.has(n.id));
        if (undismissed) setCurrent(undismissed);
      }
    };
    loadInitial();

    const channel = supabase
      .channel('notifications')
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        (payload) => {
          const n = payload.new as any;
          if (n.target === 'all' || n.target_phone === customerPhone || n.target === 'all') {
            setCurrent({
              id: n.id, title: n.title, message: n.message,
              priority: n.priority || 'normal', created_at: n.created_at,
            });
          }
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [customerPhone]);

  if (!current) return null;

  const dismiss = () => {
    setDismissed(new Set([...dismissed, current.id]));
    setCurrent(null);
    setShowDetail(false);
  };

  const isUrgent = current.priority === 'urgent' || current.priority === 'emergency';

  return (
    <>
      <div className="fixed bottom-4 right-4 z-[90] max-w-sm animate-slide-up">
        <div className={`bg-white border-l-4 rounded-sm shadow-xl overflow-hidden ${
          isUrgent ? 'border-red-500' : 'border-[#1a3a5c]'
        }`}>
          <div className={`px-4 py-2.5 flex items-center justify-between ${
            isUrgent ? 'bg-red-50' : 'bg-[#0a1628]'
          }`}>
            <div className="flex items-center gap-2">
              <Bell className={`w-4 h-4 ${isUrgent ? 'text-red-600' : 'text-white'}`} />
              <span className={`text-sm font-bold ${isUrgent ? 'text-red-700' : 'text-white'}`}>
                {isUrgent ? 'URGENT' : 'Bank of United'}
              </span>
            </div>
            <button onClick={dismiss} className="text-gray-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4">
            <p className="font-semibold text-sm text-[#0a1628] mb-1">{current.title}</p>
            <p className="text-xs text-gray-600 line-clamp-2">{current.message}</p>
            <button
              onClick={() => setShowDetail(!showDetail)}
              className="text-xs text-[#1a3a5c] font-medium mt-2 flex items-center gap-1 hover:underline"
            >
              View Details <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {showDetail && (
        <div className="fixed inset-0 bg-black/50 z-[91] flex items-center justify-center p-4" onClick={() => setShowDetail(false)}>
          <div className="bg-white rounded-sm max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-sm">{current.title}</h3>
              <button onClick={() => setShowDetail(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-gray-600 whitespace-pre-wrap">{current.message}</p>
            <p className="text-xs text-gray-400 mt-4">{new Date(current.created_at).toLocaleString()}</p>
            <button onClick={dismiss} className="w-full mt-4 py-2.5 bg-[#0a1628] text-white text-sm font-semibold rounded-sm hover:bg-[#1a3a5c]">
              Dismiss
            </button>
          </div>
        </div>
      )}
    </>
  );
}
