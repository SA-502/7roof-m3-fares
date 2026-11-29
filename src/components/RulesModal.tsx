import React from 'react';
import { Home, Play, RefreshCw, X } from 'lucide-react';
import { GameConfig } from '../types/game';

interface RulesModalProps {
  config: GameConfig;
  onResume: () => void;
  onRestartRound: () => void;
  onReturnToTitle: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({
  config,
  onResume,
  onRestartRound,
  onReturnToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-3 sm:p-4 bg-[#060B16]/80"
      role="dialog"
      aria-modal="true"
      aria-label="قواعد اللعبة وإعدادات الجولة"
    >
      <div className="animate-modal-enter w-full max-w-[540px] my-auto rounded-2xl bg-[#111B33] border border-slate-700/80 p-6 space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.75)]">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <h2 className="font-display font-black text-xl text-white">
            قوانين {config.showTitle}
          </h2>
          <button
            type="button"
            onClick={onResume}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl bg-[#0D162B] border border-slate-700 hover:border-slate-500 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
          <p>
            <strong className="text-emerald-400">هدف {config.greenTeamName} (↕):</strong>{' '}
            توصيل خط متصل من الخلايا الخضراء من الحد العلوي إلى الحد السفلي للوحة السداسية.
          </p>
          <p>
            <strong className="text-orange-400">هدف {config.orangeTeamName} (↔):</strong>{' '}
            توصيل خط متصل من الخلايا البرتقالية من الحد الأيمن إلى الحد الأيسر للوحة السداسية.
          </p>
          <p>
            <strong className="text-amber-300">طريقة اللعب:</strong>{' '}
            اختر أي خلية سداسية؛ ستبدأ إجابة السؤال بالحرف المكتوب داخل الخلية. الفائز بالإجابة
            يمتلك الخلية وتُلوّن بلون فريقه، ويمكنك في أي وقت توليد سؤال جديد بالذكاء الاصطناعي.
          </p>
          {config.timeChallenge && (
            <p>
              <strong className="text-rose-400">التحدي الزمني ({config.timerSeconds} ثانية):</strong>{' '}
              إذا انتهى الوقت قبل الإجابة تختفي الخلية من اللوحة ويضيع دور الفريق. وفي حال انغلقت جميع
              المسارات يُحسم الفوز بأكبر عدد من الخلايا.
            </p>
          )}
          <div className="pt-2 border-t border-slate-800 text-xs text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>مفتاح A: جرس الأخضر</span>
            <span>·</span>
            <span>مفتاح L: جرس البرتقالي</span>
            <span>·</span>
            <span>Esc: إيقاف مؤقت / القوانين</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onResume}
            className="flex-1 py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B1221] font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>متابعة اللعب</span>
          </button>

          <button
            type="button"
            onClick={onRestartRound}
            className="py-3 px-4 rounded-xl bg-[#0D162B] border border-slate-700 hover:border-slate-500 text-slate-200 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4" />
            <span>خلط وبدء جديد</span>
          </button>

          <button
            type="button"
            onClick={onReturnToTitle}
            className="py-3 px-4 rounded-xl bg-[#0D162B] border border-slate-700 hover:border-red-400/60 text-slate-300 hover:text-red-300 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            <span>القائمة الرئيسية</span>
          </button>
        </div>
      </div>
    </div>
  );
};
