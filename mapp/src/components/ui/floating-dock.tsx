import {useEffect, useRef, useState, type ReactElement, type ReactNode} from 'react';
import {motion, useMotionValue, useSpring, useTransform, type MotionValue} from 'motion/react';
import {IconLayoutNavbarCollapse} from '@tabler/icons-react';
import {useIsMobile} from '@/hooks/use-mobile';
import {Link} from '@/lib/runtime/navigation';
import {preferences} from '@/lib/runtime/browser';
import {cn} from '@/lib/utils';

type DockItem = {
  title: string;
  icon: ReactNode;
  href?: string;
  current?: boolean;
  trigger?: (button: ReactElement) => ReactElement;
};

type Position = {x: number; y: number};
const spring = {mass: 0.1, stiffness: 150, damping: 12};
const surface =
  'border border-border/40 bg-background/70 shadow-lg shadow-black/10 backdrop-blur-md dark:shadow-white/5';

function DockIcon({
  item,
  mouseX,
  mobile,
  onNavigate,
}: {
  item: DockItem;
  mouseX: MotionValue<number>;
  mobile: boolean;
  onNavigate: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const distance = useTransform(mouseX, (x) => {
    const rect = ref.current?.getBoundingClientRect();
    return rect ? x - rect.left - rect.width / 2 : Infinity;
  });
  const size = useSpring(useTransform(distance, [-150, 0, 150], [40, 70, 40]), spring);
  const iconSize = useSpring(useTransform(distance, [-150, 0, 150], [20, 35, 20]), spring);
  const classes =
    'flex size-full items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ring';
  const icon = (
    <motion.span
      aria-hidden="true"
      className="flex size-4 items-center justify-center [&_svg]:size-full"
      style={mobile ? {width: 16, height: 16} : {width: iconSize, height: iconSize}}
    >
      {item.icon}
    </motion.span>
  );
  const button = (
    <button type="button" aria-label={item.title} className={classes}>
      {icon}
    </button>
  );
  return (
    <motion.div
      ref={ref}
      className={cn(
        'group relative size-12 shrink-0 rounded-full md:size-10 md:bg-gray-200 md:dark:bg-neutral-800',
        mobile && surface,
      )}
      style={mobile ? {width: 48, height: 48} : {width: size, height: size}}
    >
      {item.href ? (
        <Link
          href={item.href}
          aria-label={item.title}
          aria-current={item.current ? 'page' : undefined}
          className={classes}
          onClick={onNavigate}
        >
          {icon}
        </Link>
      ) : (
        item.trigger?.(button)
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md border bg-popover px-2 py-0.5 text-xs text-popover-foreground md:group-hover:block md:group-focus-within:block"
      >
        {item.title}
      </span>
    </motion.div>
  );
}

export function FloatingDock({pages, actions}: {pages: DockItem[]; actions: DockItem[]}) {
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const mouseX = useMotionValue(Infinity);
  const storageKey = 'linux-do-cdk:dock-anchor:' + (mobile ? 'mobile' : 'desktop');
  const [position, setPosition] = useState<Position | null>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dragging = useRef(false);
  const grab = useRef({x: 0, y: 0});
  const lastPosition = useRef<Position | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    setOpen(false);
    mouseX.set(Infinity);
    try {
      const saved = JSON.parse(preferences.getItem(storageKey) ?? 'null') as Position | null;
      setPosition(saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) ? saved : null);
    } catch {
      setPosition(null);
    }
    return () => clearTimeout(pressTimer.current);
  }, [storageKey, mouseX]);

  useEffect(() => {
    const layer = region.current;
    if (!layer || !document.querySelector('#cdk-mapp[data-embedded]')) return;
    // 论坛滚动时 iframe 的高度可以远大于屏幕，intersectionRect 给出实际可见的那一段。
    const page = document.documentElement;
    const markers = layer.querySelectorAll('[data-dock-edge]');
    let lastTop = -1;
    let lastBottom = -1;
    let lastHeight = -1;
    const clip = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      const {top, bottom} = entry.intersectionRect;
      const height = window.innerHeight;
      if (lastTop === top && lastBottom === bottom && lastHeight === height) return;
      lastTop = top;
      lastBottom = bottom;
      lastHeight = height;
      layer.style.setProperty('--dock-top', Math.max(0, top) + 'px');
      layer.style.setProperty('--dock-bottom', Math.max(0, height - bottom) + 'px');
      layer.style.setProperty('--dock-visible-height', bottom - top + 'px');
      // 快速滚动可能跨过两个旧标记，在新位置重新开始观察。
      edges.disconnect();
      markers.forEach((edge) => edges.observe(edge));
    });
    const measure = () => {
      clip.unobserve(page);
      clip.observe(page);
    };
    // 长页面在滚动中可见面积可能不变。边缘标记一旦被裁切或露出，就重新取可见范围。
    const edges = new IntersectionObserver(measure, {threshold: [0, 1]});
    measure();
    window.addEventListener('resize', measure);
    return () => {
      clip.disconnect();
      edges.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest('[role="dialog"], [role="alertdialog"], [data-slot="dialog-overlay"]')
      )
        return;
      if (event.target instanceof Node && !bar.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && bar.current?.contains(document.activeElement)) {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const anchor = position ?? {x: mobile ? 1 : 0.5, y: 1};
  const below = anchor.y < 0.5;
  const renderIcon = (item: DockItem) => (
    <DockIcon
      key={item.title}
      item={item}
      mobile={mobile}
      mouseX={mouseX}
      onNavigate={() => {
        if (mobile) toggle.current?.focus({preventScroll: true});
        setOpen(false);
      }}
    />
  );
  return (
    <div
      ref={region}
      className="pointer-events-none fixed inset-x-0 top-[var(--dock-top,0px)] bottom-[var(--dock-bottom,0px)] z-40"
    >
      <i
        aria-hidden="true"
        data-dock-edge
        className="absolute left-1/2 top-[max(-1px,calc(0px-var(--dock-top,0px)))] h-0.5 w-px"
      />
      <i
        aria-hidden="true"
        data-dock-edge
        className="absolute left-1/2 bottom-[max(-1px,calc(0px-var(--dock-bottom,0px)))] h-0.5 w-px"
      />
      <div ref={area} className="absolute inset-4 bottom-[max(1rem,env(safe-area-inset-bottom))]">
        <nav
          ref={bar}
          aria-label="CDK 导航"
          className="pointer-events-auto absolute w-max select-none"
          style={{
            left: anchor.x * 100 + '%',
            top: anchor.y * 100 + '%',
            translate: -anchor.x * 100 + '% ' + -anchor.y * 100 + '%',
          }}
          onPointerDown={(event) => {
            suppressClick.current = false;
            if (
              event.button !== 0 ||
              !(event.target instanceof Element) ||
              (event.target.closest('a,button') && !toggle.current?.contains(event.target))
            )
              return;
            const nav = event.currentTarget;
            const id = event.pointerId;
            const rect = nav.getBoundingClientRect();
            grab.current = {x: event.clientX - rect.left, y: event.clientY - rect.top};
            lastPosition.current = null;
            pressTimer.current = setTimeout(() => {
              nav.setPointerCapture(id);
              dragging.current = true;
              suppressClick.current = true;
              setOpen(false);
            }, 180);
          }}
          onPointerMove={(event) => {
            if (!dragging.current || !area.current) return;
            const bounds = area.current.getBoundingClientRect();
            const box = event.currentTarget.getBoundingClientRect();
            const ratio = (offset: number, space: number) =>
              Math.max(0, Math.min(1, offset / Math.max(1, space)));
            const next = {
              x: ratio(event.clientX - bounds.left - grab.current.x, bounds.width - box.width),
              y: ratio(event.clientY - bounds.top - grab.current.y, bounds.height - box.height),
            };
            setPosition(next);
            lastPosition.current = next;
          }}
          onPointerLeave={() => clearTimeout(pressTimer.current)}
          onPointerUp={() => {
            clearTimeout(pressTimer.current);
            if (dragging.current && lastPosition.current)
              preferences.setItem(storageKey, JSON.stringify(lastPosition.current));
            dragging.current = false;
          }}
          onPointerCancel={() => {
            clearTimeout(pressTimer.current);
            dragging.current = false;
          }}
          onClickCapture={(event) => {
            if (suppressClick.current) {
              event.preventDefault();
              event.stopPropagation();
              suppressClick.current = false;
            }
          }}
        >
          <button
            ref={toggle}
            type="button"
            aria-label={open ? '收起导航' : '展开导航'}
            aria-expanded={open}
            aria-controls="cdk-dock-items"
            onClick={() => setOpen(!open)}
            className={cn(
              'flex size-12 touch-none items-center justify-center rounded-full md:hidden',
              surface,
            )}
          >
            <IconLayoutNavbarCollapse
              className={cn(
                'size-4 text-muted-foreground transition-transform',
                open && 'rotate-180',
              )}
            />
          </button>
          <div
            id="cdk-dock-items"
            onMouseMove={(event) => {
              if (!mobile) mouseX.set(event.clientX);
            }}
            onMouseLeave={() => mouseX.set(Infinity)}
            className={cn(
              mobile
                ? cn(
                    'absolute -right-2 flex-col gap-1 overflow-y-auto overscroll-contain px-2 py-1 motion-safe:animate-in motion-safe:fade-in',
                    below
                      ? 'top-full mt-1 motion-safe:slide-in-from-top-2'
                      : 'bottom-full mb-1 motion-safe:slide-in-from-bottom-2',
                    open ? 'flex' : 'hidden',
                  )
                : cn('flex h-16 touch-none items-end gap-2 rounded-xl px-4 pb-3', surface),
            )}
            style={
              mobile
                ? {
                    maxHeight:
                      'calc((var(--dock-visible-height, 100dvh) - 5rem) * ' +
                      (below ? 1 - anchor.y : anchor.y) +
                      ' - .5rem)',
                  }
                : undefined
            }
          >
            {pages.map(renderIcon)}
            <span
              aria-hidden="true"
              className="mx-2 mt-3 hidden w-px self-stretch bg-border md:block"
            />
            {actions.map(renderIcon)}
          </div>
        </nav>
      </div>
    </div>
  );
}
