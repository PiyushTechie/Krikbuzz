import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import * as React from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
type Phase = 'idle' | 'checking' | 'wrong' | 'right';
const defaultCopy = {
    title: 'Log in',
    description: 'Enter your email and password.',
    name: 'Name',
    email: 'Email',
    password: 'Password',
    submit: 'Log in',
    checking: 'Logging in',
    done: 'Welcome back',
    wrong: 'Wrong email or password. Try again.',
    show: 'Show password',
    hide: 'Hide password',
};
export interface FallingPasswordProps {
    mode?: 'login' | 'signup';
    onSubmitAuth: (creds: {
        name: string;
        email: string;
        password: string;
    }) => Promise<boolean | string>;
    onSuccess?: () => void;
    onClose?: () => void;
    onToggleMode?: () => void;
    logo?: React.ReactNode;
    defaultEmail?: string;
    gravity?: number;
    bounce?: number;
    peek?: number;
    copy?: Partial<typeof defaultCopy>;
    className?: string;
}
const SIZE = 9;
const R = SIZE / 2;
const PITCH = 14;
const PAD = 12;
const STEP = 1 / 240;
const CORNER = 15;
const ease = [0.16, 1, 0.3, 1] as const;
const JOIN = 0.34;
const good = 'var(--success, #009270)';
interface Dot {
    id: number;
    mode: 'slot' | 'free' | 'join';
    slot: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    t: number;
    leaving: boolean;
    el: HTMLSpanElement | null;
}
const noise = (n: number) => {
    const s = Math.sin(n * 12.9898) * 43758.5453;
    return s - Math.floor(s);
};
export function FallingPassword({ mode = 'login', onSubmitAuth, onSuccess, onClose, onToggleMode, logo, defaultEmail = '', gravity = 1, bounce = 0.4, peek = 0.6, copy, className = '', }: FallingPasswordProps) {
    const text = { ...defaultCopy, ...copy };
    const reduced = useReducedMotion() ?? false;
    const id = React.useId();
    const [phase, setPhase] = React.useState<Phase>('idle');
    const [name, setName] = React.useState('');
    const [email, setEmail] = React.useState(defaultEmail);
    const [password, setPassword] = React.useState('');
    const [shown, setShown] = React.useState(false);
    const [failed, setFailed] = React.useState(false);
    const [errorMsg, setErrorMsg] = React.useState<string>(text.wrong);
    const [fieldErrors, setFieldErrors] = React.useState<{
        name?: string;
        email?: string;
        password?: string;
    }>({});
    const [spacing, setSpacing] = React.useState(0);
    const [caret, setCaret] = React.useState<number | null>(null);
    const [letter, setLetter] = React.useState<number | null>(null);
    const [, redraw] = React.useReducer((n: number) => n + 1, 0);
    const card = React.useRef<HTMLFormElement>(null);
    const field = React.useRef<HTMLDivElement>(null);
    const input = React.useRef<HTMLInputElement>(null);
    const line = React.useRef<HTMLSpanElement>(null);
    const dots = React.useRef<Dot[]>([]);
    const nextId = React.useRef(0);
    const frame = React.useRef(0);
    const alive = React.useRef(true);
    const pointer = React.useRef<{
        x: number;
        y: number;
        at: number;
    } | null>(null);
    const live = React.useRef({ g: 0, e: 0, caret });
    live.current = { g: 2700 * gravity, e: Math.min(0.9, Math.max(0, bounce)), caret };
    React.useEffect(() => {
        setFailed(false);
        setPhase('idle');
        setErrorMsg(text.wrong);
        setFieldErrors({});
    }, [mode]);
    React.useLayoutEffect(() => {
        const el = input.current;
        if (!el || !el.parentElement)
            return;
        const probe = el.cloneNode() as HTMLInputElement;
        probe.removeAttribute('id');
        probe.type = 'password';
        probe.style.cssText = 'position:absolute;visibility:hidden;width:1px;padding:0;letter-spacing:0';
        el.parentElement.append(probe);
        const width = (n: number) => ((probe.value = 'x'.repeat(n)), probe.scrollWidth);
        setSpacing(PITCH - (width(42) - width(2)) / 40);
        probe.remove();
    }, []);
    const measure = () => {
        const c = card.current!;
        const b = c.getBoundingClientRect();
        const rect = (el: Element) => {
            const r = el.getBoundingClientRect();
            const left = r.left - b.left - c.clientLeft;
            const top = r.top - b.top - c.clientTop;
            return { left, top, right: left + r.width, bottom: top + r.height };
        };
        return {
            w: c.clientWidth,
            h: c.clientHeight,
            field: rect(field.current!),
            solid: [...c.querySelectorAll('[data-solid]')].map(rect),
        };
    };
    type Room = ReturnType<typeof measure>;
    const slotAt = (room: Room, n: number): [
        number,
        number
    ] => [
        room.field.left + PAD + PITCH * (n + 0.5) - (input.current?.scrollLeft ?? 0),
        (room.field.top + room.field.bottom) / 2,
    ];
    const step = (room: Room, free: Dot[]) => {
        const { g, e } = live.current;
        const hit = (d: Dot, nx: number, ny: number, depth: number) => {
            d.x += nx * depth;
            d.y += ny * depth;
            const into = d.vx * nx + d.vy * ny;
            if (into >= 0)
                return;
            const push = -into * (into < -60 ? 1 + e : 1);
            d.vx += nx * push;
            d.vy += ny * push;
        };
        const roll = (d: Dot, drag: number) => {
            d.vx = Math.sign(d.vx) * Math.max(0, Math.abs(d.vx) - drag * STEP);
        };
        for (const d of free) {
            d.vy += g * STEP;
            d.x += d.vx * STEP;
            d.y += d.vy * STEP;
            if (d.x < R)
                hit(d, 1, 0, R - d.x);
            if (d.x > room.w - R)
                hit(d, -1, 0, d.x - room.w + R);
            if (d.y > room.h - R) {
                hit(d, 0, -1, d.y - room.h + R);
                roll(d, 200);
            }
            const ox = d.x < CORNER ? CORNER : d.x > room.w - CORNER ? room.w - CORNER : d.x;
            const oy = room.h - CORNER;
            const out = Math.hypot(d.x - ox, d.y - oy);
            if (ox !== d.x && d.y > oy && out > CORNER - R) {
                hit(d, (ox - d.x) / out, (oy - d.y) / out, out - CORNER + R);
            }
            for (const s of room.solid) {
                const corner = 8;
                const cx = Math.min(s.right - corner, Math.max(s.left + corner, d.x));
                const cy = Math.min(s.bottom - corner, Math.max(s.top + corner, d.y));
                const gap = Math.hypot(d.x - cx, d.y - cy);
                if (gap === 0 || gap >= corner + R)
                    continue;
                const ny = (d.y - cy) / gap;
                hit(d, (d.x - cx) / gap, ny, corner + R - gap);
                if (ny < -0.99)
                    roll(d, 24);
            }
        }
        for (let i = 0; i < free.length; i++) {
            for (let j = i + 1; j < free.length; j++) {
                const a = free[i];
                const b = free[j];
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const gap = Math.hypot(dx, dy);
                if (gap === 0 || gap >= SIZE)
                    continue;
                const nx = dx / gap;
                const ny = dy / gap;
                const half = (SIZE - gap) / 2;
                a.x -= nx * half;
                a.y -= ny * half;
                b.x += nx * half;
                b.y += ny * half;
                const into = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
                if (into >= 0)
                    continue;
                const push = (-into * (1 + e)) / 2;
                a.vx -= nx * push;
                a.vy -= ny * push;
                b.vx += nx * push;
                b.vy += ny * push;
            }
        }
    };
    const paint = (room: Room, spare = 0) => {
        const inside = (x: number) => x > room.field.left + PAD - 1 && x < room.field.right - 40;
        for (const d of dots.current) {
            if (d.mode === 'slot')
                [d.x, d.y] = slotAt(room, d.slot);
            if (!d.el)
                continue;
            d.el.style.visibility = d.mode === 'free' || inside(d.x) ? 'visible' : 'hidden';
            const on = d.mode === 'free' && d.t >= 0 ? spare : 0;
            d.el.style.transform = `translate(${d.x + d.vx * on - R}px, ${d.y - R}px)`;
        }
        if (line.current) {
            const [x, y] = slotAt(room, (live.current.caret ?? 0) - 0.5);
            line.current.style.transform = `translate(${x}px, ${y}px)`;
            line.current.style.visibility = inside(x) ? 'visible' : 'hidden';
        }
    };
    const wake = () => {
        if (frame.current || !alive.current)
            return;
        let last = performance.now();
        let spare = 0;
        let calm = 0;
        const run = (now: number) => {
            frame.current = 0;
            if (!alive.current || !card.current)
                return;
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            spare += dt;
            const room = measure();
            let busy = false;
            for (const d of dots.current) {
                d.t += dt;
                if (d.mode === 'free' && d.t < 0)
                    busy = true;
                if (d.mode !== 'join')
                    continue;
                const u = Math.min(1, Math.max(0, d.t / (JOIN - 0.08)));
                const k = u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2;
                const [from, y] = slotAt(room, d.slot);
                d.x = from + ((room.field.left + room.field.right) / 2 - from) * k;
                d.y = y;
                if (u < 1)
                    busy = true;
            }
            const free = dots.current.filter((d) => d.mode === 'free' && d.t >= 0);
            while (spare >= STEP) {
                step(room, free);
                spare -= STEP;
            }
            calm = free.some((d) => Math.hypot(d.vx, d.vy) > 24) ? 0 : calm + dt;
            paint(room, spare);
            if (busy || (free.length > 0 && calm < 0.25))
                frame.current = requestAnimationFrame(run);
        };
        frame.current = requestAnimationFrame(run);
    };
    React.useLayoutEffect(() => {
        if (!card.current || !field.current)
            return;
        const room = measure();
        const have = dots.current.filter((d) => d.mode === 'slot').length;
        for (let n = have; n < password.length; n++) {
            const [x, y] = slotAt(room, n);
            const loose = dots.current
                .filter((d) => d.mode === 'free' && !d.leaving)
                .sort((a, b) => b.y - a.y || a.id - b.id)[0];
            if (loose)
                loose.leaving = true;
            dots.current.push({
                id: nextId.current++,
                mode: 'slot',
                slot: n,
                x,
                y,
                vx: 0,
                vy: 0,
                t: 0,
                leaving: false,
                el: null,
            });
        }
        dots.current = dots.current.filter((d) => d.mode === 'free' || d.slot < password.length);
        const typed = password.length - have === 1 && peek > 0;
        setLetter(typed ? password.length - 1 : null);
        redraw();
        wake();
        if (!typed)
            return;
        const timer = setTimeout(() => setLetter(null), peek * 1000);
        return () => clearTimeout(timer);
    }, [password]);
    React.useEffect(() => {
        const read = () => {
            const el = input.current;
            setCaret(el && document.activeElement === el && el.selectionStart === el.selectionEnd
                ? el.selectionStart
                : null);
        };
        read();
        const later = () => requestAnimationFrame(read);
        const events = ['selectionchange', 'focusin', 'focusout', 'keyup'];
        events.forEach((e) => document.addEventListener(e, later));
        return () => events.forEach((e) => document.removeEventListener(e, later));
    }, [password, shown]);
    React.useLayoutEffect(() => {
        if (card.current && field.current)
            paint(measure());
    });
    React.useEffect(() => {
        alive.current = true;
        if (!card.current)
            return;
        const watch = new ResizeObserver(() => {
            if (!card.current || !field.current)
                return;
            paint(measure());
            wake();
        });
        watch.observe(card.current);
        return () => {
            alive.current = false;
            cancelAnimationFrame(frame.current);
            frame.current = 0;
            watch.disconnect();
        };
    }, []);
    const drop = () => {
        const room = measure();
        dots.current = dots.current.filter((d) => d.mode === 'free' ||
            (!reduced && d.x > room.field.left + PAD - 1 && d.x < room.field.right - 40));
        const last = Math.max(0, ...dots.current.filter((d) => d.mode !== 'free').map((d) => d.slot));
        for (const d of dots.current) {
            if (d.mode === 'free')
                continue;
            d.mode = 'free';
            d.t = -0.27 - (last - d.slot) * 0.026;
            d.vx = 255 + noise(d.id + 5) * 45;
            d.vy = 0;
        }
        wake();
    };
    const join = () => {
        const last = Math.max(1, password.length - 1);
        for (const d of dots.current) {
            if (d.mode === 'free')
                d.leaving = true;
            else
                Object.assign(d, { mode: 'join', t: -0.08 * (d.slot / last) });
        }
        wake();
    };
    const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]{2,}@[a-zA-Z0-9-]{2,}(?:\.[a-zA-Z0-9-]{2,})*\.[a-zA-Z]{2,}$/;
    const TYPO_DOMAINS = new Set([
        'g.com',
        'gm.com',
        'gmai.com',
        'gmial.com',
        'gmal.com',
        'gmail.co',
        'yaho.com',
        'yahho.com',
        'hotmal.com',
        'outlok.com',
    ]);
    const validateForm = (): boolean => {
        const errors: {
            name?: string;
            email?: string;
            password?: string;
        } = {};
        const trimmedName = name.trim();
        const trimmedEmail = email.trim().toLowerCase();
        if (mode === 'signup') {
            if (!trimmedName) {
                errors.name = 'Name is required.';
            }
            else if (trimmedName.length < 2) {
                errors.name = 'Name must be at least 2 characters.';
            }
            else if (trimmedName.length > 80) {
                errors.name = 'Name must be 80 characters or fewer.';
            }
            else if (!/[A-Za-z]/.test(trimmedName)) {
                errors.name = 'Name must contain letters.';
            }
        }
        const domain = trimmedEmail.split('@')[1] ?? '';
        if (!trimmedEmail) {
            errors.email = 'Email is required.';
        }
        else if (!EMAIL_REGEX.test(trimmedEmail)) {
            errors.email = 'Enter a valid email address.';
        }
        else if (TYPO_DOMAINS.has(domain)) {
            errors.email = 'Email domain looks misspelled (e.g. @gmail.com).';
        }
        if (!password) {
            errors.password = 'Password is required.';
        }
        else if (mode === 'signup') {
            if (password.length < 8) {
                errors.password = 'Password must be at least 8 characters.';
            }
            else if (!/[A-Z]/.test(password)) {
                errors.password = 'Include at least one uppercase letter (A-Z).';
            }
            else if (!/[a-z]/.test(password)) {
                errors.password = 'Include at least one lowercase letter (a-z).';
            }
            else if (!/[0-9]/.test(password)) {
                errors.password = 'Include at least one number (0-9).';
            }
            else if (!/[^A-Za-z0-9]/.test(password)) {
                errors.password = 'Include at least one special character (!@#$...).';
            }
        }
        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };
    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (phase === 'checking' || phase === 'right')
            return;
        if (!validateForm()) {
            if (mode === 'signup' && name.trim().length < 2) {
                card.current?.querySelector<HTMLInputElement>(`#${CSS.escape(`${id}-name`)}`)?.focus();
            }
            else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
                card.current?.querySelector<HTMLInputElement>(`#${CSS.escape(`${id}-email`)}`)?.focus();
            }
            else {
                input.current?.focus();
            }
            return;
        }
        const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
        setPhase('checking');
        setLetter(null);
        const answer = Promise.resolve()
            .then(() => onSubmitAuth({ name: name.trim(), email: email.trim(), password }))
            .catch(() => false);
        const [result] = await Promise.all([answer, wait(380)]);
        if (!alive.current)
            return;
        if (result === true) {
            setShown(false);
            setPhase('right');
            join();
            await wait(reduced ? 450 : 850);
            if (alive.current)
                onSuccess?.();
            return;
        }
        setShown(false);
        setFailed(true);
        setErrorMsg(typeof result === 'string' && result.length > 0 ? result : text.wrong);
        setPhase('wrong');
        drop();
        setPassword('');
        input.current?.focus({ preventScroll: true });
        await wait(400);
        if (alive.current)
            setPhase((now) => (now === 'wrong' ? 'idle' : now));
    };
    const busy = phase === 'checking' || phase === 'right';
    const box = 'h-11 w-full rounded-lg border bg-white text-sm text-slate-900 shadow-sm outline-none transition focus:border-[#009270] focus:ring-2 focus:ring-[#009270]/25';
    return (<motion.form ref={card} animate={{ x: phase === 'wrong' && !reduced ? [0, -7, 7, -6, 6, 0] : 0 }} transition={{ duration: phase === 'wrong' ? 0.36 : 0, ease: 'easeInOut' }} noValidate data-phase={phase} onSubmit={submit} aria-labelledby={`${id}-title`} onClick={(e) => e.stopPropagation()} onPointerMove={(e) => {
            const c = e.currentTarget;
            const b = c.getBoundingClientRect();
            const x = e.clientX - b.left - c.clientLeft;
            const y = e.clientY - b.top - c.clientTop;
            const now = performance.now();
            const was = pointer.current;
            pointer.current = { x, y, at: now };
            if (!was)
                return;
            const dt = Math.max(0.008, (now - was.at) / 1000);
            const vx = (x - was.x) / dt;
            const vy = (y - was.y) / dt;
            const length = (x - was.x) ** 2 + (y - was.y) ** 2;
            const speed = Math.min(1, 620 / Math.max(1, Math.hypot(vx, vy)));
            for (const d of dots.current) {
                if (d.mode !== 'free' || d.t < 0 || !length)
                    continue;
                const u = Math.min(1, Math.max(0, ((d.x - was.x) * (x - was.x) + (d.y - was.y) * (y - was.y)) / length));
                if (Math.hypot(d.x - was.x - u * (x - was.x), d.y - was.y - u * (y - was.y)) > R + 10)
                    continue;
                const give = 0.55 + noise(d.id + 3) * 0.45;
                d.vx = vx * speed * give;
                d.vy = vy * speed * give - Math.hypot(vx, vy) * speed * (0.35 + noise(d.id + 7) * 0.4);
                wake();
            }
        }} onPointerLeave={() => {
            pointer.current = null;
        }} className={`relative w-96 max-w-full rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl ${className}`}>
      {onClose && (<button type="button" onClick={onClose} aria-label="Close dialog" className="absolute right-4 top-4 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
          <X className="h-4 w-4"/>
        </button>)}

      <div className="flex items-center gap-3.5 pr-6">
        {logo}
        <div className="min-w-0">
          <h1 id={`${id}-title`} className="text-lg font-bold leading-tight tracking-tight text-slate-900">
            {text.title}
          </h1>
          <p className="mt-0.5 text-xs leading-snug text-slate-500">{text.description}</p>
        </div>
      </div>

      {mode === 'signup' && (<>
          <label htmlFor={`${id}-name`} className="mt-5 block text-xs font-semibold text-slate-700">
            {text.name}
          </label>
          <input id={`${id}-name`} type="text" required autoComplete="name" aria-invalid={Boolean(fieldErrors.name)} value={name} onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name)
                    setFieldErrors((prev) => ({ ...prev, name: undefined }));
            }} placeholder="Your name" className={`mt-1.5 px-3 ${fieldErrors.name ? 'border-rose-500' : 'border-slate-300'} ${box}`}/>
          {fieldErrors.name && (<p role="alert" className="mt-1 text-[11px] font-medium text-rose-600">
              {fieldErrors.name}
            </p>)}
        </>)}

      <label htmlFor={`${id}-email`} className={`${mode === 'signup' ? 'mt-4' : 'mt-5'} block text-xs font-semibold text-slate-700`}>
        {text.email}
      </label>
      <input id={`${id}-email`} type="email" required autoComplete="username" aria-invalid={Boolean(fieldErrors.email)} value={email} onChange={(e) => {
            setEmail(e.target.value);
            if (fieldErrors.email)
                setFieldErrors((prev) => ({ ...prev, email: undefined }));
        }} placeholder="you@example.com" className={`mt-1.5 px-3 ${fieldErrors.email ? 'border-rose-500' : 'border-slate-300'} ${box}`}/>
      {fieldErrors.email && (<p role="alert" className="mt-1 text-[11px] font-medium text-rose-600">
          {fieldErrors.email}
        </p>)}

      <label htmlFor={`${id}-password`} className="mt-4 block text-xs font-semibold text-slate-700">
        {text.password}
      </label>
      <div ref={field} className="relative mt-1.5">
        <input ref={input} id={`${id}-password`} type={shown ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false} aria-invalid={failed || Boolean(fieldErrors.password)} aria-describedby={failed || fieldErrors.password ? `${id}-error` : undefined} readOnly={busy} value={password} onChange={(e) => {
            setPassword(e.target.value);
            setFailed(false);
            if (fieldErrors.password)
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
        }} onScroll={() => paint(measure())} className={`pr-10 ${box} ${failed || fieldErrors.password ? 'border-rose-500' : 'border-slate-300'} ${shown ? '' : 'text-transparent caret-transparent selection:text-transparent'}`} style={{
            paddingLeft: PAD - 1,
            letterSpacing: shown ? undefined : spacing,
            ...(phase === 'right' && {
                borderColor: good,
                boxShadow: `0 0 0 3px rgba(0, 146, 112, 0.22)`,
            }),
        }}/>
        <button type="button" aria-label={shown ? text.hide : text.show} aria-pressed={shown} onClick={() => setShown((s) => !s)} className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-md text-slate-400 hover:text-slate-700">
          {shown ? <EyeOff className="h-4 w-4"/> : <Eye className="h-4 w-4"/>}
        </button>

        {phase === 'right' && (<span aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
            <motion.span className="grid h-7 w-7 place-items-center rounded-full bg-[#009270] text-white" initial={reduced ? false : { scale: SIZE / 28, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{
                scale: { type: 'spring', stiffness: 520, damping: 26, delay: JOIN },
                opacity: { duration: 0.06, delay: JOIN - 0.06 },
            }}>
              <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.25">
                <motion.path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{
                pathLength: { duration: 0.26, delay: JOIN + 0.1, ease: 'easeOut' },
                opacity: { duration: 0.01, delay: JOIN + 0.1 },
            }}/>
              </svg>
            </motion.span>
          </span>)}
      </div>

      <p id={`${id}-error`} role="alert" className="mt-1.5 min-h-[18px] text-xs font-medium text-rose-600">
        <AnimatePresence>
          {(failed || fieldErrors.password) && (<motion.span className="block" initial={{ opacity: 0, y: reduced ? 0 : -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease }}>
              {fieldErrors.password ?? errorMsg}
            </motion.span>)}
        </AnimatePresence>
      </p>

      <button data-solid type="submit" aria-disabled={busy} className="relative mt-2 inline-flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-lg bg-[#009270] px-4 text-sm font-semibold text-white shadow-md transition hover:bg-[#007a5e] active:scale-[0.985]">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={phase === 'checking' || phase === 'right' ? phase : mode} className="inline-flex items-center gap-2" initial={{ opacity: 0, y: reduced ? 0 : 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -20 }} transition={{ duration: 0.35, ease }}>
            {phase === 'checking' && (<svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="8" cy="8" r="6.5" opacity="0.25"/>
                <motion.path d="M14.5 8A6.5 6.5 0 0 0 8 1.5" strokeLinecap="round" style={{ transformBox: 'view-box', transformOrigin: '50% 50%' }} animate={{ rotate: 360 }} transition={{ duration: 0.7, repeat: Infinity, ease: 'linear' }}/>
              </svg>)}
            {phase === 'checking' ? text.checking : phase === 'right' ? text.done : text.submit}
          </motion.span>
        </AnimatePresence>
      </button>

      {onToggleMode && (<button data-solid type="button" onClick={onToggleMode} className="mt-4 w-full text-center text-xs font-medium text-[#007a5e] hover:underline">
          {mode === 'login'
                ? "Don't have an account? Sign up"
                : 'Already have an account? Log in'}
        </button>)}

      
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
        {dots.current.map((d) => {
            const readable = letter !== null && d.mode !== 'free' && d.slot === letter;
            return (<span key={d.id} ref={(el) => {
                    d.el = el;
                }} className="absolute left-0 top-0 grid place-items-center text-sm leading-none will-change-transform" style={{ width: SIZE, height: SIZE }}>
              <motion.span className="absolute inset-0 rounded-full bg-slate-900" initial={{ scale: 0, opacity: 0 }} animate={{
                    scale: readable || d.leaving ? 0 : 1,
                    opacity: readable || d.leaving || (shown && d.mode !== 'free') || d.mode === 'join'
                        ? 0
                        : 1,
                }} onAnimationComplete={() => {
                    if (!d.leaving)
                        return;
                    dots.current = dots.current.filter((other) => other !== d);
                    redraw();
                }} transition={d.mode === 'join'
                    ? { duration: 0.06, delay: reduced ? 0 : JOIN }
                    : { duration: reduced || shown ? 0 : 0.25, ease }}/>
              <AnimatePresence>
                {readable && !shown && (<motion.span className="absolute -translate-y-px font-medium leading-none text-slate-900" initial={false} exit={{ opacity: 0 }} transition={{ duration: 0.06 }}>
                    {password[d.slot]}
                  </motion.span>)}
              </AnimatePresence>
            </span>);
        })}
        {caret !== null && !busy && !shown && (phase !== 'wrong' || password) && (<span ref={line} className="absolute left-0 top-0">
            <motion.span key={`${caret}-${password.length}`} className="absolute -top-2 left-0 h-4 w-px bg-slate-900" animate={reduced ? undefined : { opacity: [1, 1, 0, 0] }} transition={{ duration: 1.06, times: [0, 0.5, 0.5, 1], repeat: Infinity, ease: 'linear' }}/>
          </span>)}
      </div>
    </motion.form>);
}
