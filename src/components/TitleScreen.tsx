import React, { useState, type FormEvent } from 'react';
import {
  Check,
  Edit3,
  Flame,
  Grid3X3,
  LogIn,
  Monitor,
  Play,
  Plus,
  Smartphone,
  Timer,
  X,
} from 'lucide-react';
import {
  ALL_REAL_CATEGORIES,
  BoardSize,
  GameConfig,
  GLOBAL_CATEGORIES,
  RealCategory,
} from '../types/game';
import { REAL_CATEGORY_META } from '../data/questionsBank';
import { normalizeRoomCode, ROOM_CODE_PATTERN } from '../online/protocol';

interface TitleScreenProps {
  config: GameConfig;
  onChangeConfig: (next: GameConfig) => void;
  onStart: () => void;
}

const PREVIEW_RHOMBUS: Array<{
  row: number;
  col: number;
  letter: string;
  owner: 'neutral' | 'green' | 'orange';
}> = [
  { row: 0, col: 0, letter: 'ح', owner: 'green' },
  { row: 0, col: 1, letter: 'ر', owner: 'neutral' },
  { row: 0, col: 2, letter: 'و', owner: 'orange' },
  { row: 1, col: 0, letter: 'ف', owner: 'green' },
  { row: 1, col: 1, letter: 'م', owner: 'orange' },
  { row: 1, col: 2, letter: 'ع', owner: 'neutral' },
  { row: 2, col: 0, letter: 'س', owner: 'orange' },
  { row: 2, col: 1, letter: 'ف', owner: 'green' },
  { row: 2, col: 2, letter: 'أ', owner: 'neutral' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  config,
  onChangeConfig,
  onStart,
}) => {
  const [editingTitle, setEditingTitle] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [showLocalSetup, setShowLocalSetup] = useState(false);

  const update = <K extends keyof GameConfig>(key: K, value: GameConfig[K]) => {
    onChangeConfig({ ...config, [key]: value });
  };

  const toggleCategory = (cat: RealCategory) => {
    const exists = config.categories.includes(cat);
    if (exists && config.categories.length <= 1) return;
    const next = exists
      ? config.categories.filter((c) => c !== cat)
      : [...config.categories, cat];
    update('categories', next);
  };

  const handleCreateOnlineRoom = async () => {
    if (roomBusy) return;
    setRoomBusy(true);
    setRoomError(null);
    try {
      const res = await fetch('/api/rooms', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.code) {
        throw new Error(data.error || 'تعذر إنشاء الغرفة حالياً');
      }
      window.location.href = `/r/${data.code}`;
    } catch (e) {
      setRoomError(e instanceof Error ? e.message : 'تعذر إنشاء الغرفة حالياً');
      setRoomBusy(false);
    }
  };

  const handleJoinOnlineRoom = async (e: FormEvent) => {
    e.preventDefault();
    if (roomBusy) return;
    const clean = normalizeRoomCode(joinCode);
    if (!ROOM_CODE_PATTERN.test(clean)) {
      setRoomError('أدخل رمز الغرفة المكون من 6 حروف وأرقام (مثل K7M2QX)');
      return;
    }
    setRoomBusy(true);
    setRoomError(null);
    const res = await fetch(`/api/rooms/${clean}`).catch(() => null);
    if (!res || !res.ok) {
      setRoomError('لم نعثر على غرفة نشطة بهذا الرمز');
      setRoomBusy(false);
      return;
    }
    window.location.href = `/r/${clean}`;
  };

  const boardSizes: Array<{ size: BoardSize; label: string; sub: string }> = [
    { size: 4, label: '4 × 4', sub: 'سريعة' },
    { size: 5, label: '5 × 5', sub: 'الكلاسيكية' },
    { size: 6, label: '6 × 6', sub: 'كبيرة' },
  ];

  // Symmetric 3x3 rhombus preview coordinates
  const r = 24;
  const sq3 = Math.sqrt(3);
  const dx = sq3 * r + 4;
  const dy = 1.5 * r + 3.5;
  const cx0 = 64;
  const cy0 = 46;

  return (
    <div className="studio-backdrop relative min-h-[100dvh] w-full overflow-x-hidden flex flex-col justify-center">
      <main className="relative z-10 w-full max-w-[1040px] mx-auto px-4 sm:px-6 py-8 md:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Right / Hero Identity & Symmetric Rhombus Preview */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-right space-y-6">
            <div className="flex items-center gap-3.5">
              <svg
                width="62"
                height="62"
                viewBox="0 0 72 72"
                className="shrink-0 drop-shadow-[0_10px_24px_rgba(245,158,11,0.3)]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="brandGreen" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#22C55E" />
                    <stop offset="100%" stopColor="#15803D" />
                  </linearGradient>
                  <linearGradient id="brandOrange" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FB923C" />
                    <stop offset="100%" stopColor="#EA580C" />
                  </linearGradient>
                  <linearGradient id="brandGold" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FDE047" />
                    <stop offset="100%" stopColor="#F59E0B" />
                  </linearGradient>
                </defs>
                <polygon
                  points="22,6 36,14 36,30 22,38 8,30 8,14"
                  fill="url(#brandGreen)"
                  stroke="#86EFAC"
                  strokeWidth="2"
                />
                <polygon
                  points="50,6 64,14 64,30 50,38 36,30 36,14"
                  fill="url(#brandOrange)"
                  stroke="#FDBA74"
                  strokeWidth="2"
                />
                <polygon
                  points="36,30 50,38 50,54 36,62 22,54 22,38"
                  fill="url(#brandGold)"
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
                    id="show-title-input"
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
                    className="font-display text-3xl sm:text-4xl font-black bg-[#13203B] text-white border border-amber-400/70 rounded-xl px-3 py-1 outline-none w-60"
                  />
                ) : (
                  <button
                    id="edit-show-title-btn"
                    type="button"
                    onClick={() => setEditingTitle(true)}
                    title="تخصيص اسم المسابقة"
                    className="group flex items-center gap-2 text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-lg cursor-pointer"
                  >
                    <h1 className="font-display text-3xl sm:text-4xl font-black tracking-tight text-white whitespace-nowrap">
                      {config.showTitle}
                    </h1>
                    <Edit3 className="w-4 h-4 text-slate-400 group-hover:text-amber-400 transition-colors shrink-0" />
                  </button>
                )}
                <p className="text-sm text-slate-300 mt-1">
                  مسابقة الحروف الجماعية للجمعات والشلة
                </p>
              </div>
            </div>

            {/* Symmetric Rhombus Board Visual Explainer */}
            <div className="studio-card w-full max-w-[340px] rounded-2xl p-4">
              <svg viewBox="0 0 264 188" className="w-full h-auto" aria-hidden="true">
                {/* Green top & bottom bars */}
                <polygon points="34,12 178,12 170,22 42,22" fill="#16A34A" />
                <polygon points="86,166 222,166 230,176 78,176" fill="#16A34A" />
                {/* Orange slanted left & right bars */}
                <polygon points="28,16 38,24 82,162 72,172" fill="#EA580C" />
                <polygon points="184,16 236,170 225,162 174,24" fill="#EA580C" />

                {PREVIEW_RHOMBUS.map((item) => {
                  const cx = cx0 + item.col * dx + item.row * (dx / 2);
                  const cy = cy0 + item.row * dy;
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
                        fontSize="17"
                        fontWeight="900"
                        className="font-display"
                      >
                        {item.letter}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="flex items-center justify-between text-xs mt-2 px-1">
                <span className="text-emerald-400 font-bold">↕ الأخضر: من فوق لتحت</span>
                <span className="text-orange-400 font-bold">↔ البرتقالي: من اليمين لليسار</span>
              </div>
            </div>
          </div>

          {/* Left / Main Multiplayer Action Hub */}
          <div className="lg:col-span-7 space-y-4">
            {/* Primary Card: Online Multiplayer Rooms */}
            <section
              aria-labelledby="online-card-heading"
              className="studio-card rounded-3xl p-6 sm:p-7 space-y-5"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
                  <Smartphone className="w-6 h-6" />
                </div>
                <div>
                  <h2
                    id="online-card-heading"
                    className="font-display font-black text-2xl text-white"
                  >
                    العب أونلاين مع الشلة
                  </h2>
                  <p className="text-sm text-slate-300 mt-0.5 leading-relaxed">
                    كل لاعب يدخل من جواله بالرمز أو الباركود · جرس جماعي متكافئ مع شاشة عرض للتلفزيون
                  </p>
                </div>
              </div>

              <button
                id="create-online-room-btn"
                type="button"
                onClick={handleCreateOnlineRoom}
                disabled={roomBusy}
                className="animate-buzzer-ready w-full py-4 px-6 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] disabled:opacity-50 text-[#0B1221] font-display font-black text-xl flex items-center justify-center gap-2.5 transition-all cursor-pointer"
              >
                <Plus className="w-6 h-6 stroke-[2.8]" />
                <span>{roomBusy ? 'جارٍ فتح الغرفة...' : 'أنشئ غرفة جماعية جديدة'}</span>
              </button>

              <div className="flex items-center gap-3 text-xs text-slate-400">
                <span className="flex-1 h-px bg-slate-800" />
                <span>أو عندك رمز غرفة؟ ادخل مباشرة</span>
                <span className="flex-1 h-px bg-slate-800" />
              </div>

              <form onSubmit={handleJoinOnlineRoom} className="flex gap-2.5">
                <input
                  id="join-room-code-input"
                  type="text"
                  value={joinCode}
                  onChange={(e) => {
                    setRoomError(null);
                    setJoinCode(normalizeRoomCode(e.target.value));
                  }}
                  placeholder="أدخل رمز الغرفة — مثل K7M2QX"
                  dir={joinCode ? 'ltr' : 'rtl'}
                  inputMode="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  className={`flex-1 min-w-0 rounded-2xl bg-[#091122] border border-slate-700 focus:border-amber-400 outline-none px-4 py-3.5 text-center text-white ${
                    joinCode
                      ? 'font-display font-black text-xl tracking-[0.28em]'
                      : 'text-sm text-slate-300 placeholder:text-slate-400'
                  }`}
                />
                <button
                  id="join-online-room-btn"
                  type="submit"
                  disabled={roomBusy || joinCode.length < 6}
                  className="shrink-0 rounded-2xl bg-[#162443] hover:bg-[#1D2F54] border border-slate-600 hover:border-amber-400 disabled:opacity-40 px-5 sm:px-6 font-display font-extrabold text-base text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>دخول</span>
                </button>
              </form>

              {roomError && (
                <p
                  role="alert"
                  className="text-center text-sm font-bold text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl py-2 px-3"
                >
                  {roomError}
                </p>
              )}
            </section>

            {/* Secondary Card: Single-Screen Presenter Mode */}
            <section className="studio-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-800/90 border border-slate-700 text-slate-200 flex items-center justify-center shrink-0">
                    <Monitor className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-base text-white">
                      شاشة واحدة مع مقدّم (بدون جوالات)
                    </h3>
                    <p className="text-xs text-slate-400 truncate">
                      مناسب للتلفزيون أو اللابتوب عندما يدير مقدّم الجلسة شفهياً
                    </p>
                  </div>
                </div>

                <button
                  id="open-local-host-btn"
                  type="button"
                  onClick={() => setShowLocalSetup(true)}
                  className="shrink-0 px-4 py-2.5 rounded-xl bg-[#162443] hover:bg-[#1E3158] border border-slate-600 hover:border-amber-400/70 text-sm font-display font-bold text-slate-100 transition-colors cursor-pointer"
                >
                  إعداد وبدء
                </button>
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* Clean Modal for Single-Screen Presenter Setup */}
      {showLocalSetup && (
        <div
          className="fixed inset-0 z-50 bg-[#050A14]/85 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-3 sm:p-5"
          onClick={() => setShowLocalSetup(false)}
          role="dialog"
          aria-modal="true"
          aria-label="إعداد وضع الشاشة الواحدة مع مقدّم"
        >
          <div
            className="studio-card animate-modal-enter my-auto w-full max-w-[600px] rounded-3xl p-5 sm:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
              <div>
                <h2 className="font-display font-black text-xl text-white">
                  شاشة واحدة مع مقدّم
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  شاشة مشتركة للجلسة · يكشف المقدّم الإجابة ويمنح الحرف للفريق الفائز
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLocalSetup(false)}
                aria-label="إغلاق"
                className="w-9 h-9 rounded-xl bg-[#0D162B] border border-slate-700 hover:border-slate-500 text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Team Names */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="local-green-name" className="block text-xs font-bold text-emerald-400">
                  اسم الفريق الأخضر (↕ من فوق لتحت)
                </label>
                <input
                  id="local-green-name"
                  type="text"
                  maxLength={18}
                  value={config.greenTeamName}
                  onChange={(e) => update('greenTeamName', e.target.value)}
                  placeholder="الفريق الأخضر"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#091122] border border-emerald-500/40 focus:border-emerald-400 text-white text-sm font-bold outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="local-orange-name" className="block text-xs font-bold text-orange-400">
                  اسم الفريق البرتقالي (↔ من اليمين لليسار)
                </label>
                <input
                  id="local-orange-name"
                  type="text"
                  maxLength={18}
                  value={config.orangeTeamName}
                  onChange={(e) => update('orangeTeamName', e.target.value)}
                  placeholder="الفريق البرتقالي"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#091122] border border-orange-500/40 focus:border-orange-400 text-white text-sm font-bold outline-none"
                />
              </div>
            </div>

            {/* Board Size & Timer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                  <Grid3X3 className="w-3.5 h-3.5 text-amber-400" />
                  مقاس اللوحة
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {boardSizes.map((b) => {
                    const active = config.boardSize === b.size;
                    return (
                      <button
                        key={b.size}
                        type="button"
                        onClick={() => update('boardSize', b.size)}
                        className={`py-2 px-2 rounded-xl border text-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500/15 border-amber-400 text-white'
                            : 'bg-[#091122] border-slate-700 text-slate-300 hover:border-slate-500'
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

              <div className="space-y-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                  <Timer className="w-3.5 h-3.5 text-amber-400" />
                  مؤقت السؤال
                </span>
                <div className="flex items-center gap-1.5">
                  {[10, 15, 20, 30].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => update('timerSeconds', sec)}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-bold tabular-nums border transition-colors cursor-pointer ${
                        config.timerSeconds === sec
                          ? 'bg-amber-500 text-[#0B1221] border-amber-400'
                          : 'bg-[#091122] text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {sec}ث
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Multi-Select Categories */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-300">
                  تصنيفات الأسئلة (اختر واحداً أو أكثر)
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => update('categories', [...ALL_REAL_CATEGORIES])}
                    className="text-amber-300 hover:underline font-bold cursor-pointer"
                  >
                    تحديد الكل
                  </button>
                  <span className="text-slate-600">·</span>
                  <button
                    type="button"
                    onClick={() => update('categories', [...GLOBAL_CATEGORIES])}
                    className="text-sky-300 hover:underline font-bold cursor-pointer"
                  >
                    عام وعالمي فقط
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {REAL_CATEGORY_META.map((cat) => {
                  const selected = config.categories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-amber-500/18 border-amber-400 text-amber-200'
                          : 'bg-[#091122] border-slate-700 text-slate-400 hover:border-slate-500'
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5 text-amber-400" />}
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Time Challenge */}
            <button
              type="button"
              role="switch"
              aria-checked={config.timeChallenge}
              onClick={() =>
                onChangeConfig({
                  ...config,
                  timeChallenge: !config.timeChallenge,
                  timerSeconds: !config.timeChallenge ? 30 : 15,
                })
              }
              className={`w-full p-3 rounded-xl border flex items-center justify-between gap-3 text-right transition-colors cursor-pointer ${
                config.timeChallenge
                  ? 'bg-rose-500/12 border-rose-400/60 text-white'
                  : 'bg-[#091122] border-slate-700/80 text-slate-300 hover:border-slate-500'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Flame
                  className={`w-4 h-4 shrink-0 ${
                    config.timeChallenge ? 'text-rose-400' : 'text-slate-500'
                  }`}
                />
                <div className="text-xs">
                  <span className="font-bold text-white">تحدي اختفاء الخلية بانتهاء الوقت</span>
                  <span className="block text-slate-400 mt-0.5">
                    يبدأ المؤقت تلقائياً وتختفي الخلية إذا انتهى الوقت بلا إجابة
                  </span>
                </div>
              </div>
              <div
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  config.timeChallenge ? 'bg-rose-500 justify-start' : 'bg-slate-700 justify-end'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white block" />
              </div>
            </button>

            <button
              id="start-local-host-btn"
              type="button"
              onClick={() => {
                setShowLocalSetup(false);
                onStart();
              }}
              className="w-full py-3.5 px-6 rounded-2xl bg-amber-500 hover:bg-amber-400 text-[#0B1221] font-display font-black text-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>ابدأ الجلسة الآن</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
