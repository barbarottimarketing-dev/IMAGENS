// Camada de animação GSAP para o dashboard.
// Isolada em um objeto global `Anim` para manter app.js focado em lógica de estado.
const Anim = (() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Sem GSAP carregado (ex.: CDN bloqueado) ou usuário pede menos movimento:
  // todo helper vira no-op e o CSS existente cobre o essencial.
  if (reduced || typeof gsap === 'undefined') {
    const noop = () => {};
    return {
      panelIntro: noop,
      cardEnter: noop,
      eventEnter: noop,
      statusPulse: noop,
      doneCelebrate: noop,
      buttonPress: noop,
      countTo: (el, value) => { el.textContent = value; },
    };
  }

  gsap.defaults({ ease: 'power2.out', duration: 0.5 });

  function panelIntro() {
    const tl = gsap.timeline();
    tl.from('header .header-inner > *', { y: -16, autoAlpha: 0, stagger: 0.08 })
      .from('.config-panel', { y: 16, autoAlpha: 0 }, '-=0.2');
  }

  function cardEnter(card) {
    gsap.from(card, {
      autoAlpha: 0,
      y: 24,
      scale: 0.96,
      duration: 0.45,
      ease: 'back.out(1.6)',
    });
  }

  function eventEnter(el) {
    gsap.from(el, { autoAlpha: 0, y: 8, duration: 0.3, ease: 'power1.out' });
  }

  // Pisca a borda/glow do card na cor do novo status para chamar atenção
  // na mudança, além da transição CSS contínua que já existe.
  const statusColors = {
    thinking: '#ecc94b',
    tool: '#4299e1',
    done: '#48bb78',
    error: '#fc8181',
  };

  function statusPulse(card, status) {
    const color = statusColors[status];
    if (!color) return;
    gsap.fromTo(
      card,
      { boxShadow: `0 0 0 0 ${color}` },
      {
        boxShadow: `0 0 32px 4px ${color}66`,
        duration: 0.25,
        yoyo: true,
        repeat: 1,
        ease: 'power1.inOut',
        clearProps: 'boxShadow',
      }
    );
  }

  function doneCelebrate(card) {
    const tl = gsap.timeline();
    tl.to(card, { scale: 1.02, duration: 0.15, ease: 'power1.out' }).to(card, {
      scale: 1,
      duration: 0.3,
      ease: 'elastic.out(1, 0.5)',
    });
  }

  function buttonPress(btn) {
    gsap.fromTo(btn, { scale: 0.94 }, { scale: 1, duration: 0.3, ease: 'back.out(3)' });
  }

  function countTo(el, value) {
    const from = { n: Number(el.textContent) || 0 };
    gsap.to(from, {
      n: value,
      duration: 0.4,
      ease: 'power1.out',
      onUpdate: () => {
        el.textContent = Math.round(from.n);
      },
    });
  }

  return { panelIntro, cardEnter, eventEnter, statusPulse, doneCelebrate, buttonPress, countTo };
})();
