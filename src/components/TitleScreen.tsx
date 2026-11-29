import React, { useEffect, useState } from 'react';
import {
  Bot,
  Crown,
  Edit3,
  Flame,
  Globe,
  Grid3X3,
  Play,
  Timer,
  Users,
  Zap,
} from 'lucide-react';
import {
  BoardSize,
  BotDifficulty,
  GameConfig,
  GameMode,
  QuestionCategory,
} from '../types/game';
import { CATEGORIES, QUESTIONS_BANK } from '../data/questionsBank';
import { OnlineEntry } from '../online/OnlineEntry';

interface TitleScreenProps {
  config: GameConfig;
  onChangeConfig: (next: GameConfig) => void;
  onStart: () => void;
}

const STUDIO_BACKDROP = '/src/assets/images/huroof_studio_backdrop_1795336108170.jpg';

const PREVIEW_HEXES: Array<{
  row: number;
  col: number;
  letter: string;
  owner: 'neutral' | 'green' | 'orange';
}> = [
  { row: 0, col: 0, letter: 'ح', owner: 'green' },
  { row: 0, col: 1, letter: 'ر', owner: 'neutral' },
  { row: 0, col: 2, letter: 'و', owner: 'orange' },
  { row: 1, col: 0, letter: 'ف', owner: 'green' },
  { row: 1, col: 1, letter: 'أ', owner: 'orange' },
  { row: 1, col: 2, letter: 'ر', owner: 'orange' },
  { row: 2, col: 0, letter: 'س', owner: 'neutral' },
  { row: 2, col: 1, letter: 'ف', owner: 'green' },
  { row: 2, col: 2, letter: 'ق', owner: 'neutral' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  config,
  onChangeConfig,
  onStart,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [showOnline, setShowOnline] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (showOnline) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onStart, showOnline]);

  const update = <K extends keyof GameConfig>(key: K, value: GameConfig[K]) => {
    onChangeConfig({ ...config, [key]: value });
  };

  const toggleTimeChallenge = () => {
    const nextEnabled = !config.timeChallenge;
    onChangeConfig({
      ...config,
      timeChallenge: nextEnabled,
      timerSeconds: nextEnabled ? 30 : 15,
    });
  };

  const modes: Array<{
    id: GameMode;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'host',
      title: 'وضع المقدم والشلة',
      desc: 'شاشة واحدة للجلسات مع كشف الإجابة والتحكم الكامل باللوحة',
      icon: <Crown className="w-5 h-5" />,
    },
    {
      id: 'versus',
      title: 'تحدي فريقين بالجرس',
      desc: 'سباق جرس ومؤقت مع خيارات أو كتابة وفرصة سرقة تلقائية',
      icon: <Users className="w-5 h-5" />,
    },
    {
      id: 'solo',
      title: 'فردي ضد الكمبيوتر',
      desc: 'تحدَّ ذكاءً استراتيجياً يبني مساره ويقطع طريقك',
      icon: <Bot className="w-5 h-5" />,
    },
  ];

  const boardSizes: Array<{ size: BoardSize; label: string; sub: string }> = [
    { size: 4, label: '4 × 4', sub: 'جولة سريعة' },
    { size: 5, label: '5 × 5', sub: 'الكلاسيكية' },
    { size: 6, label: '6 × 6', sub: 'تحدي طويل' },
  ];

  const difficulties: Array<{ id: BotDifficulty; label: string }> = [
    { id: 'easy', label: 'سهل' },
    { id: 'medium', label: 'متوسط' },
    { id: 'hard', label: 'صعب' },
  ];

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#0B1221] flex flex-col justify-between">
      {/* Studio Backdrop Key-Art with Resilient Fallback */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {!imgFailed ? (
          <img
            src={STUDIO_BACKDROP}
            alt="استوديو مسابقة حروف"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover opacity-55 scale-[1.02]"
          />
        ) : (
          <div className="w-full h-full bg-[radial-gradient(ellipse_at_top,_#172546_0%,_#0B1221_70%)]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B1221]/80 via-[#0B1221]/72 to-[#0B1221]/95" />
      </div>

      {/* Main Centered Game Shell Stage */}
      <main className="relative z-10 flex-1 w-full max-w-[1220px] mx-auto px-5 py-6 md:py-10 flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Showcase & Title Lockup Column */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-right space-y-6">
            {/* Bespoke SVG Game Emblem Lockup */}
            <div className="flex flex-col items-center lg:items-start gap-3">
              <div className="flex items-center gap-3.5">
                <svg
                  width="64"
                  height="64"
                  viewBox="0 0 72 72"
                  className="shrink-0 drop-shadow-[0_8px_24px_rgba(245,158,11,0.35)]"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="logoGreen" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#22C55E" />
                      <stop offset="100%" stopColor="#15803D" />
                    </linearGradient>
                    <linearGradient id="logoOrange" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#FB923C" />
                      <stop offset="100%" stopColor="#EA580C" />
                    </linearGradient>
                    <linearGradient id="logoGold" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FDE047" />
                      <stop offset="100%" stopColor="#F59E0B" />
                    </linearGradient>
                  </defs>
                  <polygon
                    points="22,6 36,14 36,30 22,38 8,30 8,14"
                    fill="url(#logoGreen)"
                    stroke="#86EFAC"
                    strokeWidth="2"
                  />
                  <polygon
                    points="50,6 64,14 64,30 50,38 36,30 36,14"
                    fill="url(#logoOrange)"
                    stroke="#FDBA74"
                    strokeWidth="2"
                  />
                  <polygon
                    points="36,30 50,38 50,54 36,62 22,54 22,38"
                    fill="url(#logoGold)"
                    stroke="#FEF9C3"
                    strokeWidth="2.2"
                  />
                  <text
                    x="36"
                    y="48"
                    textAnchor="middle"
                    fill="#0B1221"
                    fontSize="19"
                    fontWeight="900"
                    className="font-display"
                  >
                    ح
                  </text>
                </svg>

                <div className="flex flex-col items-start">
                  {editingTitle ? (
                    <input
                      type="text"
                      value={config.showTitle}
                      onChange={(e) => update('showTitle', e.target.value)}
                      onBlur={() => {
                        if (!config.showTitle.trim()) update('showTitle', 'حروف مع فارس');
                        setEditingTitle(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setEditingTitle(false);
                      }}
                      autoFocus
                      maxLength={28}
                      className="font-display text-3xl sm:text-4xl font-black bg-[#16223B] text-white border border-amber-400/70 rounded-xl px-3 py-1 outline-none w-64"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingTitle(true)}
                      title="اضغط لتخصيص اسم المسابقة"
                      className="group flex items-center gap-2.5 text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-lg"
                    >
                      <h1 className="font-display text-4xl sm:text-5xl font-black tracking-tight text-white [text-wrap:balance]">
                        {config.showTitle}
                      </h1>
                      <Edit3 className="w-4 h-4 text-slate-400 group-hover:text-amber-400 transition-colors shrink-0" />
                    </button>
                  )}
                  <p className="text-sm text-slate-400 mt-1">
                    مسابقة الحروف السداسية · الأخضر ↕ مقابل البرتقالي ↔
                  </p>
                </div>
              </div>
            </div>

            {/* Interactive Miniature Hex Board Showcase */}
            <div className="w-full max-w-[340px] rounded-2xl bg-[#111B33]/85 border border-slate-700/60 p-4">
              <svg viewBox="0 0 280 215" className="w-full h-auto" aria-hidden="true">
                <rect x="20" y="6" width="240" height="14" rx="7" fill="#16A34A" />
                <rect x="20" y="195" width="240" height="14" rx="7" fill="#16A34A" />
                <rect x="6" y="24" width="14" height="167" rx="7" fill="#EA580C" />
                <rect x="260" y="24" width="14" height="167" rx="7" fill="#EA580C" />

                {PREVIEW_HEXES.map((item) => {
                  const r = 27;
                  const w = Math.sqrt(3) * r + 4;
                  const h = 1.5 * r + 4;
                  const cx = 64 + item.col * w + (item.row % 2 === 1 ? w / 2 : 0);
                  const cy = 54 + item.row * h;
                  const pts = Array.from({ length: 6 }, (_, i) => {
                    const a = ((60 * i - 30) * Math.PI) / 180;
                    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
                  }).join(' ');
                  const fill =
                    item.owner === 'green'
                      ? '#16A34A'
                      : item.owner === 'orange'
                        ? '#EA580C'
                        : '#F8FAFC';
                  const textFill = item.owner === 'neutral' ? '#0F172A' : '#FFFFFF';
                  return (
                    <g key={`${item.row}-${item.col}`}>
                      <polygon
                        points={pts}
                        fill={fill}
                        stroke={item.owner === 'neutral' ? '#CBD5E1' : '#FEF08A'}
                        strokeWidth="1.5"
                      />
                      <text
                        x={cx}
                        y={cy + 1}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={textFill}
                        fontSize="19"
                        fontWeight="800"
                        className="font-display"
                      >
                        {item.letter}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="flex items-center justify-between text-xs text-slate-300 mt-2 px-1">
                <span className="text-emerald-400 font-semibold">
                  ↕ {config.greenTeamName}: أعلى ↔ أسفل
                </span>
                <span className="text-orange-400 font-semibold">
                  ↔ {config.orangeTeamName}: يمين ↔ يسار
                </span>
              </div>
            </div>

            {/* Two clear ways to play */}
            <div className="w-full max-w-[380px] space-y-3">
              <button
                type="button"
                onClick={() => setShowOnline(true)}
                className="w-full flex items-center gap-3 py-3.5 px-5 rounded-2xl bg-sky-600 hover:bg-sky-500 active:scale-[0.99] text-white shadow-[0_12px_30px_rgba(2,132,199,0.35)] transition-all duration-150 cursor-pointer text-start"
              >
                <span className="shrink-0 w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center">
                  <Globe className="w-6 h-6" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block font-display font-black text-xl">العب أونلاين</span>
                  <span className="block text-xs text-sky-100/90">كل واحد يلعب من جواله · رابط ورمز وباركود</span>
                </span>
              </button>

              <button
                type="button"
                onClick={onStart}
                className="w-full flex items-center gap-3 py-3.5 px-5 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-[#0B1221] shadow-[0_12px_30px_rgba(245,158,11,0.3)] transition-all duration-150 cursor-pointer text-start"
              >
                <span className="shrink-0 w-11 h-11 rounded-xl bg-[#0B1221]/15 flex items-center justify-center">
                  <Play className="w-6 h-6 fill-current" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block font-display font-black text-xl">العب على جهاز واحد</span>
                  <span className="block text-xs text-[#0B1221]/75">شاشة وحدة للشلة · الإعدادات تحت</span>
                </span>
              </button>

              <p className="hidden lg:block text-xs text-slate-400 text-center">
                Enter للبدء · A جرس الأخضر · L جرس البرتقالي · Esc الإيقاف والقواعد
              </p>
            </div>
          </div>

          {/* Configuration Console Column */}
          <div className="lg:col-span-7 rounded-2xl bg-[#111B33]/92 border border-slate-700/70 p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-2 pb-1 border-b border-slate-700/60">
              <Play className="w-4 h-4 text-amber-400 fill-current" />
              <h2 className="font-display font-black text-lg text-white">إعدادات اللعب على جهاز واحد</h2>
            </div>
            {/* Step 1: Play Mode */}
            <div className="space-y-3">
              <label className="block font-display font-bold text-base text-white">
                اختر وضع اللعب
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {modes.map((m) => {
                  const active = config.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => update('mode', m.id)}
                      className={`text-right p-4 rounded-xl border transition-all duration-150 cursor-pointer flex flex-col gap-2 ${
                        active
                          ? 'bg-amber-500/15 border-amber-400 text-white'
                          : 'bg-[#0D162B] border-slate-700/80 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                          active
                            ? 'bg-amber-500 text-[#0B1221]'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {m.icon}
                      </div>
                      <div className="font-display font-bold text-sm leading-snug">
                        {m.title}
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{m.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Grid Size & Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2.5">
                <span className="flex items-center gap-2 font-display font-bold text-sm text-slate-200">
                  <Grid3X3 className="w-4 h-4 text-amber-400" />
                  مقاس اللوحة السداسية
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {boardSizes.map((b) => {
                    const active = config.boardSize === b.size;
                    return (
                      <button
                        key={b.size}
                        type="button"
                        onClick={() => update('boardSize', b.size)}
                        className={`py-2.5 px-2 rounded-xl border text-center transition-all duration-150 cursor-pointer ${
                          active
                            ? 'bg-amber-500/15 border-amber-400 text-white'
                            : 'bg-[#0D162B] border-slate-700/80 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <div className="font-display font-extrabold text-sm tabular-nums" dir="ltr">
                          {b.label}
                        </div>
                        <div className="text-[11px] text-slate-400">{b.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <label
                  htmlFor="category-select"
                  className="flex items-center gap-2 font-display font-bold text-sm text-slate-200"
                >
                  <Zap className="w-4 h-4 text-amber-400" />
                  تصنيف الأسئلة
                </label>
                <select
                  id="category-select"
                  value={config.category}
                  onChange={(e) => update('category', e.target.value as QuestionCategory)}
                  className="w-full h-[58px] px-4 rounded-xl bg-[#0D162B] border border-slate-700/80 text-white text-sm font-medium focus:border-amber-400 focus:outline-none cursor-pointer"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id} className="bg-[#0D162B] text-white">
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Step 3: Team Names */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="green-team-input"
                  className="block text-xs font-bold text-emerald-400"
                >
                  اسم الفريق الأخضر (أعلى ↔ أسفل)
                </label>
                <input
                  id="green-team-input"
                  type="text"
                  maxLength={18}
                  value={config.greenTeamName}
                  onChange={(e) => update('greenTeamName', e.target.value)}
                  placeholder="الفريق الأخضر"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0D162B] border border-emerald-500/40 focus:border-emerald-400 text-white text-sm outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="orange-team-input"
                  className="block text-xs font-bold text-orange-400"
                >
                  {config.mode === 'solo'
                    ? 'اسم الخصم (الكمبيوتر - يمين ↔ يسار)'
                    : 'اسم الفريق البرتقالي (يمين ↔ يسار)'}
                </label>
                <input
                  id="orange-team-input"
                  type="text"
                  maxLength={18}
                  value={config.orangeTeamName}
                  onChange={(e) => update('orangeTeamName', e.target.value)}
                  placeholder="الفريق البرتقالي"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0D162B] border border-orange-500/40 focus:border-orange-400 text-white text-sm outline-none"
                />
              </div>
            </div>

            {/* Step 4: Time Challenge Toggle + Timer & Bot Difficulty */}
            <div className="space-y-4 pt-3 border-t border-slate-800">
              {/* Time Challenge Toggle Row */}
              <button
                type="button"
                role="switch"
                aria-checked={config.timeChallenge}
                onClick={toggleTimeChallenge}
                className={`w-full p-3.5 rounded-xl border flex items-center justify-between gap-4 text-right transition-all duration-150 cursor-pointer ${
                  config.timeChallenge
                    ? 'bg-rose-500/12 border-rose-400/70 text-white'
                    : 'bg-[#0D162B] border-slate-700/80 text-slate-300 hover:border-slate-500'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      config.timeChallenge
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    <Flame className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-display font-bold text-sm text-white">
                      خيار التحدي الزمني ({config.timerSeconds} ثانية للسؤال)
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      يبدأ العدّ التنازلي فوراً؛ إذا انتهى الوقت قبل الإجابة تختفي الخلية من اللوحة ويضيع الدور
                    </p>
                  </div>
                </div>

                {/* Toggle Pill Switch */}
                <div
                  className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 flex items-center ${
                    config.timeChallenge ? 'bg-rose-500 justify-start' : 'bg-slate-700 justify-end'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                </div>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                    <Timer className="w-3.5 h-3.5 text-amber-400" />
                    مدة المؤقت لكل سؤال
                  </span>
                  <div className="flex items-center gap-2">
                    {[10, 15, 20, 30].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => update('timerSeconds', sec)}
                        className={`flex-1 py-2 rounded-lg text-xs font-bold tabular-nums border transition-colors cursor-pointer ${
                          config.timerSeconds === sec
                            ? 'bg-amber-500 text-[#0B1221] border-amber-400'
                            : 'bg-[#0D162B] text-slate-300 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {sec} ث
                      </button>
                    ))}
                  </div>
                </div>

                {config.mode === 'solo' ? (
                  <div className="space-y-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                      <Bot className="w-3.5 h-3.5 text-orange-400" />
                      مستوى ذكاء الكمبيوتر
                    </span>
                    <div className="flex items-center gap-2">
                      {difficulties.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => update('botDifficulty', d.id)}
                          className={`flex-1 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                            config.botDifficulty === d.id
                              ? 'bg-orange-500 text-white border-orange-400'
                              : 'bg-[#0D162B] text-slate-300 border-slate-700 hover:border-slate-500'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col justify-center text-xs text-slate-400 leading-relaxed">
                    <span>
                      يضم البنك المدمج <strong className="text-slate-200 tabular-nums">{QUESTIONS_BANK.length}</strong>{' '}
                      سؤالاً عربياً وخليجياً، مع توليد أسئلة ذكية وإحصائيات دقة دائرية بنهاية كل جولة.
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
      {showOnline && <OnlineEntry onClose={() => setShowOnline(false)} />}
    </div>
  );
};
