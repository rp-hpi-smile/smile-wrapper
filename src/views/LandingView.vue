<script setup>
import { useRouter } from 'vue-router'
import landingImage from '../assets/landing.png'

const router = useRouter()

/* Acronym parts: highlighted letter + rest of word + trailing text */
const acronym = [
  { letter: 'S', rest: 'mart ' },
  { letter: 'M', rest: 'onitoring for ' },
  { letter: 'I', rest: 'ndividualized ' },
  { letter: 'L', rest: 'iving and ' },
  { letter: 'E', rest: 'ngagement' },
]
</script>

<template>
  <!-- Ported from the first (hero) section of the original SMILE site bundle -->
  <section class="landing-layout">
    <div class="grid-bg"></div>

    <div class="hero-media">
      <img :src="landingImage" alt="SMILE Technology" class="hero-image" />
      <div class="scan-line" aria-hidden="true"></div>
      <div class="hero-fade"></div>
    </div>

    <div class="hero-content">
      <!-- Wordmark with the main Start action beside it. -->
      <div class="hero-row">
        <h1 class="hero-title">SMILE</h1>
        <button
          type="button"
          class="hero-start smile-btn smile-btn--primary"
          @click="router.push({ name: 'intake' })"
        >
          Start <span aria-hidden="true">→</span>
        </button>
      </div>
      <p class="hero-subtitle">
        <template v-for="part in acronym" :key="part.letter">
          <span class="accent">{{ part.letter }}</span
          >{{ part.rest }}
        </template>
      </p>

      <button type="button" class="scroll-hint" @click="router.push({ name: 'intake' })">
        <div class="scroll-line"></div>
        <span>Start Scan</span>
      </button>
    </div>

    <div class="corner corner-tl"></div>
    <div class="corner corner-tr"></div>
    <div class="corner corner-bl"></div>
    <div class="corner corner-br"></div>
  </section>
</template>

<style scoped>
.landing-layout {
  position: relative;
  width: 100%;
  height: var(--smile-vh, 100vh);
  overflow: hidden;
  background: #000;
  color: #fff;
}

/* .grid-bg, opacity-50 */
.grid-bg {
  position: absolute;
  inset: 0;
  opacity: 0.5;
  background-image:
    linear-gradient(rgb(var(--smile-cyan-rgb) / 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgb(var(--smile-cyan-rgb) / 0.03) 1px, transparent 1px);
  background-size: 50px 50px;
}

/* Image wrapper: GSAP scale 1.2 + blur(10px) -> 1 + blur(0), 1.5s power2.out, delay 0.3s */
.hero-media {
  position: absolute;
  inset: 0;
  animation: hero-media-in 1.5s cubic-bezier(0.25, 0.46, 0.45, 0.94) 0.3s both;
}

.hero-image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
}

/* .scan-line, h-1, starts at top 5%, yoyo to 95% over 4s */
.scan-line {
  position: absolute;
  left: 0;
  top: 5%;
  width: 100%;
  height: 0.25rem;
  background: linear-gradient(
    90deg,
    transparent 0%,
    var(--smile-cyan) 20%,
    #00ffff 50%,
    var(--smile-cyan) 80%,
    transparent 100%
  );
  box-shadow:
    0 0 10px var(--smile-cyan),
    0 0 20px var(--smile-cyan),
    0 0 40px var(--smile-cyan);
  animation: scan 4s ease-in-out infinite;
}

/* bg-gradient-to-b from-transparent via-transparent to-black/80 */
.hero-fade {
  position: absolute;
  inset: 0;
  background: linear-gradient(to bottom, transparent, transparent, rgba(0, 0, 0, 0.8));
}

/* absolute inset-0 flex flex-col items-start justify-center z-10 pl-[6%] md:pl-[10%] */
.hero-content {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  padding-left: 6%;
}

/* text-[15vw] md:text-[12vw] font-black tracking-wider text-transparent, stroked */
.hero-title {
  margin: 0;
  font-family: var(--smile-display);
  font-size: 15vw;
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.05em;
  text-align: left;
  color: transparent;
  -webkit-text-stroke: 2px rgb(var(--smile-cyan-rgb) / 0.8);
  text-shadow:
    0 0 30px rgb(var(--smile-cyan-rgb) / 0.5),
    0 0 60px rgb(var(--smile-cyan-rgb) / 0.3);
  /* GSAP: opacity 0, y 50 -> 1, 0; 1s power3.out, starts at 1.0s */
  animation: rise-50 1s cubic-bezier(0.215, 0.61, 0.355, 1) 1s both;
}

/* Wordmark + Start button on one line. */
.hero-row {
  display: flex;
  align-items: center;
  gap: clamp(24px, 4vw, 56px);
}
/* Large shared primary button (look: .smile-btn--primary). */
.hero-start {
  min-height: 72px;
  padding: 0 var(--smile-sp-32);
  font-size: var(--smile-fs-24);
  animation: rise-50 1s cubic-bezier(0.215, 0.61, 0.355, 1) 1.2s both;
}

/* mt-4 text-lg md:text-2xl text-white/90 font-light tracking-widest max-w-2xl */
.hero-subtitle {
  margin: 1rem 0 0;
  max-width: 42rem;
  font-family: 'Rajdhani', sans-serif;
  font-size: 1.125rem;
  line-height: 1.75rem;
  font-weight: 300;
  letter-spacing: 0.1em;
  text-align: left;
  color: rgba(255, 255, 255, 0.9);
  white-space: pre-wrap;
  /* GSAP: opacity 0, y 30 -> 1, 0; 0.8s power3.out, starts at 1.5s */
  animation: rise-30 0.8s cubic-bezier(0.215, 0.61, 0.355, 1) 1.5s both;
}

.accent {
  color: var(--smile-cyan);
}

/* absolute bottom-20 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 */
.scroll-hint {
  position: absolute;
  bottom: 5rem;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: none;
  border: none;
  font: inherit;
  cursor: pointer;
}

.scroll-hint:hover span,
.scroll-hint:focus-visible span {
  color: var(--smile-cyan);
  text-shadow: 0 0 10px rgb(var(--smile-cyan-rgb) / 0.6);
}

.scroll-hint:focus-visible {
  outline: 2px solid var(--smile-cyan);
  outline-offset: 4px;
}

.scroll-line {
  width: 1px;
  height: 4rem;
  background: linear-gradient(to bottom, transparent, var(--smile-cyan), transparent);
}

.scroll-hint span {
  font-size: 0.75rem;
  line-height: 1rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: rgb(var(--smile-cyan-rgb) / 0.6);
}

/* Corner brackets: absolute 2rem in, w-16 h-16, border-2 var(--smile-cyan)/40 */
.corner {
  position: absolute;
  width: 4rem;
  height: 4rem;
  border: 0 solid rgb(var(--smile-cyan-rgb) / 0.4);
}
.corner-tl {
  top: 2rem;
  left: 2rem;
  border-left-width: 2px;
  border-top-width: 2px;
}
.corner-tr {
  top: 2rem;
  right: 2rem;
  border-right-width: 2px;
  border-top-width: 2px;
}
.corner-bl {
  bottom: 2rem;
  left: 2rem;
  border-left-width: 2px;
  border-bottom-width: 2px;
}
.corner-br {
  bottom: 2rem;
  right: 2rem;
  border-right-width: 2px;
  border-bottom-width: 2px;
}

/* md: breakpoint */
@media (min-width: 768px) {
  .hero-content {
    padding-left: 10%;
  }
  .hero-title {
    font-size: 12vw;
  }
  .hero-subtitle {
    font-size: 1.5rem;
    line-height: 2rem;
  }
}

@keyframes hero-media-in {
  from {
    transform: scale(1.2);
    filter: blur(10px);
  }
  to {
    transform: scale(1);
    filter: blur(0);
  }
}

@keyframes rise-50 {
  from {
    opacity: 0;
    transform: translateY(50px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes rise-30 {
  from {
    opacity: 0;
    transform: translateY(30px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* Original @keyframes scan */
@keyframes scan {
  0%,
  100% {
    top: 5%;
    opacity: 0.5;
  }
  50% {
    top: 95%;
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hero-media,
  .hero-title,
  .hero-start,
  .hero-subtitle,
  .scan-line {
    animation: none;
  }
}
</style>
