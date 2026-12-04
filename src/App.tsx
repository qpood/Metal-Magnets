import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { initHeroCanvas } from './webgl/heroCanvas';
import { initSpecsCanvas, type Specs3DController } from './webgl/specsCanvas';
import heroStudioImg from './assets/images/octopus_hero_studio_1796375497907.jpg';
import showcaseBasaltImg from './assets/images/octopus_showcase_basalt_1796375499565.jpg';
import showcaseInteriorImg from './assets/images/octopus_showcase_interior_1796375500212.jpg';
import bentoMacroImg from './assets/images/octopus_bento_macro_1796375502839.jpg';
import compareDayImg from './assets/images/octopus_compare_day_1796375506278.jpg';
import compareNightImg from './assets/images/octopus_compare_night_1796375503229.jpg';

gsap.registerPlugin(ScrollTrigger);

const REAL_PALM_PHOTO =
  '/assets/aistudio/63ada03c83ce0ef881ba4b6e926d614c_bf4055e9.jpg';

type FinishId = 'gilded-abyss' | 'obsidian-gold' | 'silver-tide';
type EditionId = 'card' | 'giftbox' | 'duo-set';

interface BagItem {
  finish: FinishId;
  edition: EditionId;
  editionLabel: string;
  price: number;
  qty: number;
}

const FINISH_META: Record<
  FinishId,
  { name: string; dot: string; note: string }
> = {
  'gilded-abyss': {
    name: '鎏金深海',
    dot: '#D4A24C',
    note: '24K 仿金浮雕 · 碧海钴蓝透漆',
  },
  'obsidian-gold': {
    name: '黑曜古金',
    dot: '#8C6A34',
    note: '做旧古铜金雕 · 午夜幽蓝深漆',
  },
  'silver-tide': {
    name: '月光秘银',
    dot: '#9BB2C4',
    note: '哑光秘银镀层 · 冰川海蓝透漆',
  },
};

const EDITION_OPTIONS: {
  id: EditionId;
  label: string;
  price: number;
  scale: number;
  contents: string;
  code: string;
}[] = [
  {
    id: 'card',
    label: '藏品卡装',
    price: 128,
    scale: 0.94,
    contents: '烫金浮雕收藏背卡 + 独立防尘绒袋',
    code: 'STD-01',
  },
  {
    id: 'giftbox',
    label: '绒布典藏礼盒',
    price: 168,
    scale: 1.0,
    contents: '深海蓝磁吸绒布礼盒 + 擦拭布 + 编号收藏卡',
    code: 'BOX-01',
  },
  {
    id: 'duo-set',
    label: '双枚礼赠套装',
    price: 248,
    scale: 1.06,
    contents: '两枚同镀色藏品 + 双位高定礼盒与定制礼袋',
    code: 'DUO-02',
  },
];

const SHOWCASE_STAGES = [
  {
    src: showcaseBasaltImg,
    alt: '亚特兰蒂斯巨型章鱼鎏金浮雕金属冰箱贴立于湿润黑曜玄武岩展台',
    index: '01 / 04',
    title: '深海鎏金浮雕',
    sub: '高落差立体模雕勾勒巨型章鱼舒展触腕与吸盘肌理，水波焦散之下尽显金属雕塑张力',
  },
  {
    src: showcaseInteriorImg,
    alt: '巨型章鱼金属冰箱贴稳固吸附于现代海岸公寓暗色拉丝冰箱门面',
    index: '02 / 04',
    title: '归家海境陈设',
    sub: '背部内嵌强力隐形磁片，轻松吸附于冰箱、展示墙或书房金属板，延续三亚蔚蓝记忆',
  },
  {
    src: bentoMacroImg,
    alt: '巨型章鱼冰箱贴微距细节展示渐变蓝绿透明滴胶、紫色水母与红珊瑚',
    index: '03 / 04',
    title: '四层透亮滴胶',
    sub: '手工逐层填充青碧至深钴的半透明珐琅烤漆，细微气泡、紫色水母与红珊瑚皆纤毫毕现',
  },
  {
    src: compareNightImg,
    alt: '暗夜暖光聚光下的巨型章鱼藏品与底部亚特兰蒂斯三亚蓝色盾牌垂坠铭牌',
    index: '04 / 04',
    title: '亚特兰蒂斯印记',
    sub: '底部活动金属扣环衔接半透明蓝盾垂坠铭牌，精致铭刻 ATLANTIS SANYA 限定藏品徽记',
  },
];

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [isMobileLayout, setIsMobileLayout] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 900px)').matches
      : false
  );
  const [finish, setFinish] = useState<FinishId>('gilded-abyss');
  const [edition, setEdition] = useState<EditionId>('giftbox');
  const [activeStage, setActiveStage] = useState<number>(0);
  const [captionBlur, setCaptionBlur] = useState<boolean>(false);
  const [splitPct, setSplitPct] = useState<number>(50);
  const [splitAnimate, setSplitAnimate] = useState<boolean>(false);
  const [bag, setBag] = useState<BagItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [checkedOut, setCheckedOut] = useState<boolean>(false);
  const [orderCode, setOrderCode] = useState<string>('');

  const heroCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const specsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const specs3DRef = useRef<Specs3DController | null>(null);
  const heroStageRef = useRef<HTMLDivElement | null>(null);
  const tiltWrapRef = useRef<HTMLDivElement | null>(null);
  const vitrineRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const showcaseRef = useRef<HTMLElement | null>(null);
  const mobileCarouselRef = useRef<HTMLDivElement | null>(null);
  const frameRefs = useRef<(HTMLElement | null)[]>([]);
  const bentoGridRef = useRef<HTMLDivElement | null>(null);
  const compWrapRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef<boolean>(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const stageIdxRef = useRef<number>(0);
  const stageTimerRef = useRef<number | null>(null);
  const checkoutTimerRef = useRef<number | null>(null);
  const selectedConfigRef = useRef<{
    finish: FinishId;
    edition: EditionId;
  }>({ finish: 'gilded-abyss', edition: 'giftbox' });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        theme === 'dark' ? '#070c14' : '#f4f6f9'
      );
    }
  }, [theme]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)');
    const onChange = (e: MediaQueryListEvent) => {
      setIsMobileLayout(e.matches);
    };
    setIsMobileLayout(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [drawerOpen]);

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

    const cleanupHeroGl = initHeroCanvas(heroCanvasRef.current);
    const specsController = initSpecsCanvas(
      specsCanvasRef.current,
      selectedConfigRef.current.finish
    );
    specs3DRef.current = specsController;

    let lenis: InstanceType<typeof Lenis> | null = null;
    let lenisTicker: ((time: number) => void) | null = null;
    // Use native smooth momentum scrolling on mobile/touch viewports to avoid iOS/Android jitter
    if (!prefersReduced && !isMobileLayout && !isTouchDevice) {
      lenis = new Lenis({
        duration: 1.05,
        easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });
      lenis.on('scroll', ScrollTrigger.update);
      lenisTicker = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(lenisTicker);
      gsap.ticker.lagSmoothing(0);
    }

    let targetRotX = 0;
    let targetRotY = 0;
    let curRotX = 0;
    let curRotY = 0;
    let velX = 0;
    let velY = 0;
    let tiltTicker: (() => void) | null = null;

    const heroStage = heroStageRef.current;
    const onHeroMove = (e: PointerEvent) => {
      if (!heroStage || e.pointerType === 'touch') return;
      const rect = heroStage.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      targetRotY = nx * 13;
      targetRotX = -ny * 9;
      if (vitrineRef.current) {
        vitrineRef.current.style.setProperty(
          '--sheen-x',
          `${(50 + nx * 36).toFixed(1)}%`
        );
        vitrineRef.current.style.setProperty(
          '--sheen-y',
          `${(40 + ny * 34).toFixed(1)}%`
        );
      }
    };
    const onHeroLeave = () => {
      targetRotX = 0;
      targetRotY = 0;
      if (vitrineRef.current) {
        vitrineRef.current.style.setProperty('--sheen-x', '50%');
        vitrineRef.current.style.setProperty('--sheen-y', '35%');
      }
    };

    if (
      heroStage &&
      tiltWrapRef.current &&
      !prefersReduced &&
      !isMobileLayout &&
      !isTouchDevice
    ) {
      heroStage.addEventListener('pointermove', onHeroMove);
      heroStage.addEventListener('pointerleave', onHeroLeave);
      tiltTicker = () => {
        const ax = (targetRotX - curRotX) * 0.08;
        const ay = (targetRotY - curRotY) * 0.08;
        velX = (velX + ax) * 0.82;
        velY = (velY + ay) * 0.82;
        curRotX += velX;
        curRotY += velY;
        if (tiltWrapRef.current) {
          tiltWrapRef.current.style.transform = `rotateX(${curRotX.toFixed(2)}deg) rotateY(${curRotY.toFixed(2)}deg)`;
        }
        if (shadowRef.current) {
          shadowRef.current.style.transform = `translateX(${(-curRotY * 1.4).toFixed(1)}px) scale(${1 - Math.abs(curRotX) * 0.01})`;
        }
      };
      gsap.ticker.add(tiltTicker);
    }

    const gsapCtx = gsap.context(() => {
      if (prefersReduced) return;

      // Desktop pinned 4-stage wipe showcase (mobile uses native touch-snap carousel)
      if (!isMobileLayout) {
        const frames = frameRefs.current.filter(
          (el): el is HTMLElement => el !== null
        );
        if (showcaseRef.current && frames.length === 4) {
          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: showcaseRef.current,
              start: 'top top',
              end: '+=280%',
              pin: true,
              scrub: 0.65,
              onUpdate: (self: { progress: number }) => {
                const t = self.progress * 3.5;
                let nextIdx = 0;
                if (t >= 3.07) nextIdx = 3;
                else if (t >= 2.02) nextIdx = 2;
                else if (t >= 0.97) nextIdx = 1;

                if (nextIdx !== stageIdxRef.current) {
                  stageIdxRef.current = nextIdx;
                  setCaptionBlur(true);
                  if (stageTimerRef.current !== null) {
                    window.clearTimeout(stageTimerRef.current);
                  }
                  stageTimerRef.current = window.setTimeout(() => {
                    stageTimerRef.current = null;
                    setActiveStage(nextIdx);
                    setCaptionBlur(false);
                  }, 100);
                }
              },
            },
          });

          const wipeStarts = [0.25, 1.3, 2.35];
          frames.forEach((frame, i) => {
            if (i === 0) return;
            tl.fromTo(
              frame,
              { clipPath: 'inset(0 0 0 100%)' },
              { clipPath: 'inset(0 0 0 0%)', ease: 'none', duration: 0.8 },
              wipeStarts[i - 1]
            );
          });
          tl.set({}, {}, 3.5);
        }
      }

      if (bentoGridRef.current && !isMobileLayout) {
        gsap.from('.reveal-tile', {
          y: 26,
          scale: 0.97,
          opacity: 0,
          duration: 0.65,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: bentoGridRef.current,
            start: 'top 82%',
            once: true,
          },
        });
      }
    });

    return () => {
      if (stageTimerRef.current !== null) {
        window.clearTimeout(stageTimerRef.current);
        stageTimerRef.current = null;
      }
      if (checkoutTimerRef.current !== null) {
        window.clearTimeout(checkoutTimerRef.current);
        checkoutTimerRef.current = null;
      }
      cleanupHeroGl();
      specsController.dispose();
      specs3DRef.current = null;
      gsapCtx.revert();
      if (tiltTicker) gsap.ticker.remove(tiltTicker);
      if (lenisTicker) gsap.ticker.remove(lenisTicker);
      lenis?.destroy();
      heroStage?.removeEventListener('pointermove', onHeroMove);
      heroStage?.removeEventListener('pointerleave', onHeroLeave);
    };
  }, [isMobileLayout]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const selectStage = (idx: number) => {
    stageIdxRef.current = idx;
    if (isMobileLayout) {
      setActiveStage(idx);
      const track = mobileCarouselRef.current;
      if (track) {
        const card = track.children[idx] as HTMLElement | undefined;
        if (card) {
          track.scrollTo({
            left: card.offsetLeft - track.offsetLeft,
            behavior: 'smooth',
          });
        }
      }
      return;
    }

    setCaptionBlur(true);
    if (stageTimerRef.current !== null) {
      window.clearTimeout(stageTimerRef.current);
    }
    stageTimerRef.current = window.setTimeout(() => {
      stageTimerRef.current = null;
      setActiveStage(idx);
      setCaptionBlur(false);
    }, 110);
    frameRefs.current.forEach((frame, i) => {
      if (!frame) return;
      frame.style.clipPath =
        i <= idx ? 'inset(0 0 0 0%)' : 'inset(0 0 0 100%)';
    });
  };

  const handleMobileCarouselScroll = () => {
    const track = mobileCarouselRef.current;
    if (!track || track.children.length === 0) return;
    const firstCard = track.children[0] as HTMLElement;
    const stride = firstCard.offsetWidth + 14;
    if (stride <= 0) return;
    const idx = Math.max(
      0,
      Math.min(SHOWCASE_STAGES.length - 1, Math.round(track.scrollLeft / stride))
    );
    if (idx !== stageIdxRef.current) {
      stageIdxRef.current = idx;
      setActiveStage(idx);
    }
  };

  const updateSplit = (pct: number, animate: boolean) => {
    const clamped = Math.max(0, Math.min(100, pct));
    setSplitAnimate(animate);
    setSplitPct(clamped);
  };

  const handleHandlePointerDown = (e: {
    stopPropagation: () => void;
    pointerId: number;
    clientX: number;
  }) => {
    e.stopPropagation();
    isDraggingRef.current = true;
    const wrap = compWrapRef.current;
    if (!wrap) return;
    wrap.setPointerCapture(e.pointerId);
    const rect = wrap.getBoundingClientRect();
    updateSplit(((e.clientX - rect.left) / rect.width) * 100, false);
  };

  const handleCompPointerDown = (e: {
    currentTarget: HTMLDivElement;
    pointerId: number;
    pointerType: string;
    clientX: number;
    clientY: number;
  }) => {
    if (e.pointerType === 'mouse') {
      isDraggingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      const rect = e.currentTarget.getBoundingClientRect();
      updateSplit(((e.clientX - rect.left) / rect.width) * 100, false);
    } else {
      touchStartRef.current = { x: e.clientX, y: e.clientY };
    }
  };

  const handleCompPointerMove = (e: {
    currentTarget: HTMLDivElement;
    pointerId: number;
    clientX: number;
    clientY: number;
  }) => {
    if (!isDraggingRef.current && touchStartRef.current) {
      const dx = Math.abs(e.clientX - touchStartRef.current.x);
      const dy = Math.abs(e.clientY - touchStartRef.current.y);
      if (dx > 8 && dx > dy * 1.2) {
        isDraggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      } else if (dy > 10) {
        touchStartRef.current = null;
        return;
      }
    }
    if (!isDraggingRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    updateSplit(((e.clientX - rect.left) / rect.width) * 100, false);
  };

  const handleCompPointerUp = () => {
    isDraggingRef.current = false;
    touchStartRef.current = null;
  };

  const selectFinish = (nextFinish: FinishId) => {
    selectedConfigRef.current.finish = nextFinish;
    setFinish(nextFinish);
    specs3DRef.current?.setFinish(nextFinish);
  };

  const selectEdition = (nextEdition: EditionId) => {
    selectedConfigRef.current.edition = nextEdition;
    setEdition(nextEdition);
  };

  const cancelPendingCheckout = () => {
    if (checkoutTimerRef.current !== null) {
      window.clearTimeout(checkoutTimerRef.current);
      checkoutTimerRef.current = null;
      setCheckedOut(false);
      setOrderCode('');
    }
  };

  const addToBag = () => {
    cancelPendingCheckout();
    const activeCfg = selectedConfigRef.current;
    const edMeta =
      EDITION_OPTIONS.find((item) => item.id === activeCfg.edition) ??
      EDITION_OPTIONS[1];

    setBag((prev) => {
      const idx = prev.findIndex(
        (item) =>
          item.finish === activeCfg.finish && item.edition === activeCfg.edition
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          finish: activeCfg.finish,
          edition: activeCfg.edition,
          editionLabel: edMeta.label,
          price: edMeta.price,
          qty: 1,
        },
      ];
    });
    setDrawerOpen(true);
  };

  const updateBagQty = (idx: number, delta: number) => {
    cancelPendingCheckout();
    setBag((prev) => {
      const next = [...prev];
      const updatedQty = next[idx].qty + delta;
      if (updatedQty <= 0) {
        next.splice(idx, 1);
      } else {
        next[idx] = { ...next[idx], qty: updatedQty };
      }
      return next;
    });
  };

  const handleCheckout = () => {
    if (checkedOut) return;
    if (checkoutTimerRef.current !== null) {
      window.clearTimeout(checkoutTimerRef.current);
    }
    const generatedCode = `ATL-${Math.floor(1000 + Math.random() * 9000)}`;
    setOrderCode(generatedCode);
    setCheckedOut(true);
    checkoutTimerRef.current = window.setTimeout(() => {
      checkoutTimerRef.current = null;
      setBag([]);
      setCheckedOut(false);
      setOrderCode('');
      setDrawerOpen(false);
    }, 1500);
  };

  const activeEdition =
    EDITION_OPTIONS.find((opt) => opt.id === edition) ?? EDITION_OPTIONS[1];
  const totalQty = bag.reduce((sum, item) => sum + item.qty, 0);
  const totalPrice = bag.reduce((sum, item) => sum + item.price * item.qty, 0);

  return (
    <>
      <div className="grain-overlay" aria-hidden="true" />

      <header className="site-header" id="site-header">
        <div className="container header-inner">
          <a
            href="#hero"
            className="brand-lockup"
            aria-label="亚特兰蒂斯藏品首页"
          >
            <svg
              className="brand-mark"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 2.5L15 8.5L12 10.5L9 8.5L12 2.5Z"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path
                d="M4.5 14.5C6.8 12.2 9.5 12.2 12 14.5C14.5 16.8 17.2 16.8 19.5 14.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <path
                d="M6.5 19C8.3 17.4 10.2 17.4 12 19C13.8 20.6 15.7 20.6 17.5 19"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <span>亚特兰蒂斯 · 藏品</span>
          </a>

          <nav className="header-links" aria-label="主导航">
            <a href="#showcase" className="nav-link">
              展厅
            </a>
            <a href="#light" className="nav-link">
              光影
            </a>
            <a href="#craft" className="nav-link">
              工艺
            </a>
            <a href="#order" className="nav-link">
              选购
            </a>
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="icon-btn theme-toggle"
              id="theme-toggle"
              aria-label="切换深浅色主题"
              title={theme === 'dark' ? '切换至浅色艺廊模式' : '切换至深海暗色模式'}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              <svg
                id="theme-icon-sun"
                width="18"
                height="18"
                viewBox="0 0 256 256"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="128"
                  cy="128"
                  r="54"
                  stroke="currentColor"
                  strokeWidth="18"
                />
                <line
                  x1="128"
                  y1="24"
                  x2="128"
                  y2="44"
                  stroke="currentColor"
                  strokeWidth="18"
                  strokeLinecap="round"
                />
                <line
                  x1="128"
                  y1="212"
                  x2="128"
                  y2="232"
                  stroke="currentColor"
                  strokeWidth="18"
                  strokeLinecap="round"
                />
                <line
                  x1="24"
                  y1="128"
                  x2="44"
                  y2="128"
                  stroke="currentColor"
                  strokeWidth="18"
                  strokeLinecap="round"
                />
                <line
                  x1="212"
                  y1="128"
                  x2="232"
                  y2="128"
                  stroke="currentColor"
                  strokeWidth="18"
                  strokeLinecap="round"
                />
                <line
                  x1="54"
                  y1="54"
                  x2="68"
                  y2="68"
                  stroke="currentColor"
                  strokeWidth="18"
                  strokeLinecap="round"
                />
                <line
                  x1="188"
                  y1="188"
                  x2="202"
                  y2="202"
                  stroke="currentColor"
                  strokeWidth="18"
                  strokeLinecap="round"
                />
                <line
                  x1="54"
                  y1="202"
                  x2="68"
                  y2="188"
                  stroke="currentColor"
                  strokeWidth="18"
                  strokeLinecap="round"
                />
                <line
                  x1="188"
                  y1="68"
                  x2="202"
                  y2="54"
                  stroke="currentColor"
                  strokeWidth="18"
                  strokeLinecap="round"
                />
              </svg>
              <svg
                id="theme-icon-moon"
                width="18"
                height="18"
                viewBox="0 0 256 256"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M210.69 158.18A96.78 96.78 0 0 1 192 160 96.11 96.11 0 0 1 96 64a96.78 96.78 0 0 1 1.82-18.69A96.04 96.04 0 1 0 210.69 158.18Z"
                  stroke="currentColor"
                  strokeWidth="18"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              className="icon-btn bag-trigger"
              id="bag-trigger"
              aria-label="打开购物袋"
              onClick={() => setDrawerOpen(true)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 256 256"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="32"
                  y="72"
                  width="192"
                  height="144"
                  rx="16"
                  stroke="currentColor"
                  strokeWidth="18"
                />
                <path
                  d="M88 72V64a40 40 0 0 1 80 0v8"
                  stroke="currentColor"
                  strokeWidth="18"
                  strokeLinecap="round"
                />
              </svg>
              <span className="bag-count" id="bag-count">
                {totalQty}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* SECTION 1: Product-First Mobile Hero / Asymmetric Desktop Hero */}
        <section id="hero" className="hero">
          <canvas
            ref={heroCanvasRef}
            id="hero-gl-canvas"
            className="hero-canvas"
            aria-hidden="true"
          />

          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="meta-kicker">
                <span>三亚亚特兰蒂斯限定</span>
                <span className="meta-sep" aria-hidden="true">
                  ·
                </span>
                <span>Giant Octopus 巨型章鱼</span>
              </div>
              <h1 className="hero-title">深海鎏金，掌中浮雕。</h1>
              <p className="hero-sub">
                以失落海底奇境为灵感，高密度锌合金立体压铸 3D 巨型章鱼浮雕，
                辅以四层手工渐变透亮滴胶与可摆动蓝盾垂坠铭牌，将三亚深海的粼粼光影凝驻于日常空间。
              </p>

              <div className="hero-actions">
                <a href="#order" className="btn btn-primary hero-cta-primary">
                  立即定制选购
                </a>
                <a href="#showcase" className="btn btn-ghost hero-cta-secondary">
                  浏览藏品展厅
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 256 256"
                    fill="none"
                    aria-hidden="true"
                  >
                    <line
                      x1="64"
                      y1="64"
                      x2="192"
                      y2="192"
                      stroke="currentColor"
                      strokeWidth="20"
                      strokeLinecap="round"
                    />
                    <polyline
                      points="88 192 192 192 192 88"
                      stroke="currentColor"
                      strokeWidth="20"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </a>
              </div>

              <div className="hero-meta-strip">
                <span>3D 仿金浮雕</span>
                <span className="meta-sep" aria-hidden="true">
                  ·
                </span>
                <span>四层透亮烤漆</span>
                <span className="meta-sep" aria-hidden="true">
                  ·
                </span>
                <span>活动蓝盾垂坠</span>
                <span className="meta-sep" aria-hidden="true">
                  ·
                </span>
                <span>强磁隐形背贴</span>
              </div>
            </div>

            <div className="hero-stage" ref={heroStageRef} id="hero-stage">
              <div
                className="artifact-tilt-wrap"
                ref={tiltWrapRef}
                id="artifact-tilt-wrap"
              >
                <div className="artifact-vitrine" ref={vitrineRef}>
                  <div className="artifact-sheen" aria-hidden="true" />
                  <img
                    src={heroStudioImg}
                    alt="亚特兰蒂斯三亚巨型章鱼鎏金立体浮雕金属冰箱贴影棚主图"
                    className="artifact-hero-img"
                    id="hero-artifact-img"
                    data-finish={finish}
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>
              <div
                className="artifact-shadow"
                ref={shadowRef}
                aria-hidden="true"
              />

              <div
                className="hero-swatches"
                role="radiogroup"
                aria-label="选择金属镀色版本"
              >
                {(Object.keys(FINISH_META) as FinishId[]).map((key) => {
                  const meta = FINISH_META[key];
                  const isActive = finish === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      className={`swatch-btn${isActive ? ' is-active' : ''}`}
                      data-finish={key}
                      aria-checked={isActive}
                      aria-label={`${meta.name}镀色`}
                      onClick={() => selectFinish(key)}
                    >
                      <span
                        className="swatch-dot"
                        style={{ background: meta.dot }}
                      />
                      <span className="swatch-label">{meta.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: Adaptive Showcase — Native Swipe Carousel on Mobile / Pinned Wipe on Desktop */}
        {isMobileLayout ? (
          <section id="showcase" className="mobile-showcase-section">
            <div className="container">
              <div className="mobile-showcase-header">
                <div className="meta-kicker">
                  <span>四幕藏品展厅</span>
                  <span className="meta-sep" aria-hidden="true">
                    ·
                  </span>
                  <span>左右滑动浏览</span>
                </div>
                <h2 className="section-title">近观深海工艺</h2>
              </div>

              <div
                className="mobile-carousel-track"
                ref={mobileCarouselRef}
                onScroll={handleMobileCarouselScroll}
                aria-label="四幕藏品展厅滑动轮播"
              >
                {SHOWCASE_STAGES.map((stage) => (
                  <article key={stage.title} className="mobile-carousel-card">
                    <div className="mobile-carousel-media">
                      <img
                        src={stage.src}
                        alt={stage.alt}
                        className="mobile-carousel-img"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div className="mobile-carousel-body">
                      <span className="caption-index">{stage.index}</span>
                      <h3 className="mobile-carousel-title">{stage.title}</h3>
                      <p className="mobile-carousel-sub">{stage.sub}</p>
                    </div>
                  </article>
                ))}
              </div>

              <div
                className="mobile-showcase-dots"
                role="tablist"
                aria-label="展厅幕次切换"
              >
                {SHOWCASE_STAGES.map((stage, i) => (
                  <button
                    key={stage.title}
                    type="button"
                    role="tab"
                    aria-selected={activeStage === i}
                    className={`mobile-dot-btn${
                      activeStage === i ? ' is-active' : ''
                    }`}
                    aria-label={`第 ${i + 1} 幕：${stage.title}`}
                    onClick={() => selectStage(i)}
                  >
                    <span className="mobile-dot-bar" />
                  </button>
                ))}
              </div>
            </div>
          </section>
        ) : (
          <section id="showcase" ref={showcaseRef} className="showcase-pin">
            <div className="showcase-viewport" id="showcase-viewport">
              <div className="showcase-frames" id="showcase-frames">
                {SHOWCASE_STAGES.map((stage, i) => (
                  <figure
                    key={stage.title}
                    ref={(el: HTMLElement | null) => {
                      frameRefs.current[i] = el;
                    }}
                    className={`showcase-frame${i === 0 ? ' is-active' : ''}`}
                    data-index={i}
                  >
                    <img
                      src={stage.src}
                      alt={stage.alt}
                      className="showcase-img"
                      referrerPolicy="no-referrer"
                    />
                  </figure>
                ))}
              </div>

              <div className="showcase-hud">
                <div
                  className={`showcase-caption${captionBlur ? ' is-blurring' : ''}`}
                  id="showcase-caption"
                >
                  <span className="caption-index">
                    {SHOWCASE_STAGES[activeStage].index}
                  </span>
                  <h2 className="caption-title" id="caption-title">
                    {SHOWCASE_STAGES[activeStage].title}
                  </h2>
                  <p className="caption-sub" id="caption-sub">
                    {SHOWCASE_STAGES[activeStage].sub}
                  </p>
                </div>

                <div
                  className="showcase-dots"
                  role="tablist"
                  aria-label="展厅幕次切换"
                >
                  {SHOWCASE_STAGES.map((stage, i) => (
                    <button
                      key={stage.title}
                      type="button"
                      role="tab"
                      aria-selected={activeStage === i}
                      className={`stage-dot${activeStage === i ? ' is-active' : ''}`}
                      aria-label={`第 ${i + 1} 幕：${stage.title}`}
                      onClick={() => selectStage(i)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* SECTION 3: Interactive Daylight vs Night Glow Comparison Slider */}
        <section id="light" className="light-section">
          <div className="container light-grid">
            <div
              className="comparison-wrap"
              ref={compWrapRef}
              id="comparison-wrap"
              onPointerDown={handleCompPointerDown}
              onPointerMove={handleCompPointerMove}
              onPointerUp={handleCompPointerUp}
              onPointerCancel={handleCompPointerUp}
            >
              <div className="comparison-layer comparison-night">
                <img
                  src={compareNightImg}
                  alt="暗夜展厅暖光射灯下的巨型章鱼鎏金金属反光效果"
                  className="comparison-img"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div
                className="comparison-layer comparison-day"
                id="comparison-day"
                style={{
                  clipPath: `inset(0 ${100 - splitPct}% 0 0)`,
                  transition: splitAnimate
                    ? 'clip-path 380ms var(--ease-out)'
                    : 'none',
                }}
              >
                <img
                  src={compareDayImg}
                  alt="海岸自然日光下巨型章鱼藏品的碧蓝渐变透明烤漆质感"
                  className="comparison-img"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="comparison-corner-labels" aria-hidden="true">
                <span className="corner-label-day">日光清透</span>
                <span className="corner-label-night">暗夜鎏金</span>
              </div>

              <div
                className={`comparison-handle${
                  splitPct <= 2 || splitPct >= 98 ? ' is-edge' : ''
                }`}
                id="comparison-handle"
                role="slider"
                tabIndex={0}
                aria-label="拖动对比日光清透与暗夜鎏金光影"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(splitPct)}
                style={{
                  left: `clamp(24px, ${splitPct}%, calc(100% - 24px))`,
                  transition: splitAnimate
                    ? 'left 380ms var(--ease-out)'
                    : 'none',
                }}
                onPointerDown={handleHandlePointerDown}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') updateSplit(splitPct - 8, true);
                  if (e.key === 'ArrowRight') updateSplit(splitPct + 8, true);
                }}
              >
                <div className="handle-line" />
                <div className="handle-knob">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 256 256"
                    fill="none"
                    aria-hidden="true"
                  >
                    <polyline
                      points="176 144 208 176 176 208"
                      stroke="currentColor"
                      strokeWidth="22"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <line
                      x1="48"
                      y1="176"
                      x2="208"
                      y2="176"
                      stroke="currentColor"
                      strokeWidth="22"
                      strokeLinecap="round"
                    />
                    <polyline
                      points="80 112 48 80 80 48"
                      stroke="currentColor"
                      strokeWidth="22"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <line
                      x1="208"
                      y1="80"
                      x2="48"
                      y2="80"
                      stroke="currentColor"
                      strokeWidth="22"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>
            </div>

            <div className="light-copy">
              <div className="meta-kicker">
                <span>双态材质光学</span>
                <span className="meta-sep" aria-hidden="true">
                  ·
                </span>
                <span>拖动或点击切换光影</span>
              </div>
              <h2 className="section-title">日光清透，暗夜鎏金。</h2>
              <p className="section-sub">
                自然日光穿过四层手工半透明烤漆，映出三亚浅海般的澄澈蓝绿与立体海纹；
                入夜置身室内暖光之下，24K 仿金立体章鱼浮雕则迸发出博物馆藏品般的温润金泽。
              </p>

              <div
                className="segmented-control"
                role="tablist"
                aria-label="光影场景切换"
              >
                <button
                  type="button"
                  role="tab"
                  className={`seg-btn${splitPct >= 98 ? ' is-active' : ''}`}
                  aria-selected={splitPct >= 98}
                  onClick={() => updateSplit(100, true)}
                >
                  日光清透
                </button>
                <button
                  type="button"
                  role="tab"
                  className={`seg-btn${splitPct <= 2 ? ' is-active' : ''}`}
                  aria-selected={splitPct <= 2}
                  onClick={() => updateSplit(0, true)}
                >
                  暗夜鎏金
                </button>
              </div>

              <div className="craft-metrics">
                <div className="metric-item">
                  <span className="metric-value">4 层</span>
                  <span className="metric-label">手工渐变透漆工艺</span>
                </div>
                <div className="metric-item">
                  <span className="metric-value">24K</span>
                  <span className="metric-label">高落差仿金浮雕电镀</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: Asymmetric 3-Tile Craftsmanship Bento */}
        <section id="craft" className="bento-section">
          <div className="container">
            <div className="section-header-stack">
              <div className="meta-kicker">
                <span>精工微雕与实拍比例</span>
                <span className="meta-sep" aria-hidden="true">
                  ·
                </span>
                <span>锌合金立体压铸</span>
              </div>
              <h2 className="section-title">微雕精工，触手可及。</h2>
            </div>

            <div className="bento-grid" ref={bentoGridRef}>
              <article className="bento-tile bento-tall reveal-tile">
                <img
                  src={bentoMacroImg}
                  alt="巨型章鱼金属浮雕与紫水母红珊瑚微距特写"
                  className="bento-img"
                  referrerPolicy="no-referrer"
                />
                <div className="bento-footer">
                  <h3 className="bento-title">3D 立体精雕与渐变烤漆</h3>
                  <p className="bento-sub">
                    逐一雕刻章鱼触腕吸盘、悬浮紫水母与海底红珊瑚，手工点漆呈现景泰蓝般剔透景深
                  </p>
                </div>
              </article>

              <article className="bento-tile bento-top reveal-tile">
                <img
                  src={REAL_PALM_PHOTO}
                  alt="掌心手持巨型章鱼亚特兰蒂斯金属冰箱贴实拍比例图"
                  className="bento-img bento-img-palm"
                  referrerPolicy="no-referrer"
                />
                <div className="bento-footer">
                  <h3 className="bento-title">掌心质感 · 实拍比例</h3>
                  <p className="bento-sub">
                    实心锌合金沉稳手感，真实还原掌心大小与金属折射光泽
                  </p>
                </div>
              </article>

              <article className="bento-tile bento-bottom reveal-tile">
                <span className="specs-3d-hint" aria-hidden="true">
                  360° 拖动赏析
                </span>
                <canvas
                  ref={specsCanvasRef}
                  id="specs-gl-canvas"
                  className="specs-canvas"
                  aria-label="可 360 度旋转赏析的巨型章鱼深海浮雕 3D 模型"
                />
                <div className="bento-footer bento-footer-specs">
                  <span className="spec-caption">ATLANTIS · NO.08</span>
                  <h3 className="bento-title bento-title-mono">88 × 58 mm</h3>
                  <p className="bento-sub">78 g 锌合金压铸 · 隐形软磁背贴</p>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* SECTION 5: Interactive Finish & Edition Configurator + Order */}
        <section id="order" className="order-section">
          <div className="container order-grid">
            <div className="order-preview" id="order-preview">
              <div className="order-plinth" aria-hidden="true" />
              <img
                src={heroStudioImg}
                alt={`巨型章鱼深海浮雕冰箱贴 ${FINISH_META[finish].name} 预览`}
                className="order-artifact-img"
                id="order-artifact-img"
                data-finish={finish}
                referrerPolicy="no-referrer"
                style={{ transform: `scale(${activeEdition.scale})` }}
              />
              <div className="order-edition-note">
                <span>{FINISH_META[finish].name}</span>
                <span>{activeEdition.code}</span>
              </div>
            </div>

            <div className="order-panel">
              <div className="meta-kicker">
                <span>亚特兰蒂斯·三亚 官方限定</span>
                <span className="meta-sep" aria-hidden="true">
                  ·
                </span>
                <span>现货直发</span>
              </div>
              <h2 className="section-title">巨型章鱼深海浮雕冰箱贴</h2>
              <div className="order-price-row">
                <p className="order-price" id="order-price">
                  ¥{activeEdition.price}
                </p>
                <span className="order-stock">满 ¥199 顺丰包邮</span>
              </div>

              <div className="config-group">
                <div className="config-label">
                  <span>金属镀色版本</span>
                  <span className="config-label-hint">
                    {FINISH_META[finish].note}
                  </span>
                </div>
                <div className="option-row" id="order-finish-row">
                  {(Object.keys(FINISH_META) as FinishId[]).map((key) => {
                    const meta = FINISH_META[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`option-btn${
                          finish === key ? ' is-active' : ''
                        }`}
                        onClick={() => selectFinish(key)}
                      >
                        <span
                          className="dot"
                          style={{ background: meta.dot }}
                        />
                        {meta.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="config-group">
                <div className="config-label">
                  <span>发售礼盒规格</span>
                  <span className="config-label-hint">{activeEdition.label}</span>
                </div>
                <div className="option-row" id="order-edition-row">
                  {EDITION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`option-btn${
                        edition === opt.id ? ' is-active' : ''
                      }`}
                      onClick={() => selectEdition(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="spec-list">
                <div className="spec-row">
                  <span className="spec-key">主体材质</span>
                  <span className="spec-val">高密度锌合金 · 仿金电镀浮雕</span>
                </div>
                <div className="spec-row">
                  <span className="spec-key">表面工艺</span>
                  <span className="spec-val">3D 立体模雕 · 四层渐变透明滴胶</span>
                </div>
                <div className="spec-row">
                  <span className="spec-key">包装清单</span>
                  <span className="spec-val">{activeEdition.contents}</span>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-full"
                id="add-to-bag-btn"
                onClick={addToBag}
              >
                <span className="btn-label" id="add-to-bag-label">
                  加入购物袋 · ¥{activeEdition.price}
                </span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <span className="footer-brand">亚特兰蒂斯 · 藏品</span>
          <span className="footer-tag">Giant Octopus 深海浮雕纪念系列</span>
          <span className="footer-copy">© 2026 Atlantis Sanya Collectibles</span>
        </div>
      </footer>

      {/* Mobile Sticky Thumb-Zone Purchase Bar */}
      <div
        className="mobile-buy-bar"
        aria-label="快捷选购栏"
        hidden={drawerOpen}
      >
        <a href="#order" className="mobile-buy-summary">
          <span className="mobile-buy-price">¥{activeEdition.price}</span>
          <span className="mobile-buy-meta">
            {FINISH_META[finish].name} · {activeEdition.label}
          </span>
        </a>
        <button
          type="button"
          className="btn btn-primary mobile-buy-cta"
          onClick={addToBag}
        >
          加入购物袋
        </button>
      </div>

      {/* Slide-Over Drawer (Desktop) / Rounded Bottom Sheet (Mobile) */}
      <div
        className="drawer-backdrop"
        id="drawer-backdrop"
        hidden={!drawerOpen}
        onClick={() => setDrawerOpen(false)}
      />
      <aside
        className="bag-drawer"
        id="bag-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        hidden={!drawerOpen}
      >
        <div className="drawer-grab-bar" aria-hidden="true" />
        <div className="drawer-header">
          <h2 id="drawer-title" className="drawer-title">
            购物袋
          </h2>
          <button
            type="button"
            className="icon-btn"
            id="drawer-close"
            aria-label="关闭购物袋"
            onClick={() => setDrawerOpen(false)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 256 256"
              fill="none"
              aria-hidden="true"
            >
              <line
                x1="200"
                y1="56"
                x2="56"
                y2="200"
                stroke="currentColor"
                strokeWidth="20"
                strokeLinecap="round"
              />
              <line
                x1="200"
                y1="200"
                x2="56"
                y2="56"
                stroke="currentColor"
                strokeWidth="20"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <div className="drawer-body" id="drawer-body">
          <div className="drawer-empty" id="drawer-empty" hidden={bag.length > 0}>
            <p>您的购物袋还是空的。</p>
            <a
              href="#order"
              className="btn btn-primary btn-sm"
              id="drawer-empty-cta"
              onClick={() => setDrawerOpen(false)}
            >
              前往挑选藏品
            </a>
          </div>

          <div
            className="drawer-items"
            id="drawer-items"
            hidden={bag.length === 0}
          >
            {bag.map((item, idx) => (
              <div
                key={`${item.finish}-${item.edition}`}
                className="bag-item"
              >
                <img
                  src={heroStudioImg}
                  alt="巨型章鱼深海浮雕冰箱贴"
                  className="bag-item-thumb"
                  data-finish={item.finish}
                  referrerPolicy="no-referrer"
                />
                <div className="bag-item-info">
                  <div className="bag-item-name">巨型章鱼深海浮雕冰箱贴</div>
                  <div className="bag-item-meta">
                    {FINISH_META[item.finish].name} · {item.editionLabel}（¥
                    {item.price}）
                  </div>
                  <div className="bag-qty-row">
                    <button
                      type="button"
                      className="qty-btn"
                      aria-label="减少数量"
                      onClick={() => updateBagQty(idx, -1)}
                    >
                      -
                    </button>
                    <span className="bag-qty">{item.qty}</span>
                    <button
                      type="button"
                      className="qty-btn"
                      aria-label="增加数量"
                      onClick={() => updateBagQty(idx, 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          className="drawer-footer"
          id="drawer-footer"
          hidden={bag.length === 0}
        >
          <div className="drawer-total-row">
            <span>合计</span>
            <span className="drawer-total" id="drawer-total">
              ¥{totalPrice}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-full"
            id="checkout-btn"
            disabled={checkedOut}
            onClick={handleCheckout}
          >
            {checkedOut ? `订单已确认（${orderCode}）` : '立即结账'}
          </button>
        </div>
      </aside>
    </>
  );
}
