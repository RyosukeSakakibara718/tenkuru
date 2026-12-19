'use strict';
const mat = document.querySelector('.mat');
const counter = document.querySelector('#step-counter');
const number = document.querySelector('#step-number');
const message = document.querySelector('#step-text');
const next = document.querySelector('#demo-next');
const steps = ['手札からモンスターを召喚', '効果を発動して、次の処理へ', 'もう1体を特殊召喚'];
let step = 0;
message.setAttribute('aria-live', 'polite');
next.addEventListener('click', () => {
  step = (step + 1) % steps.length;
  mat.dataset.step = String(step + 1);
  number.textContent = String(step + 1).padStart(2, '0');
  counter.textContent = `${number.textContent} / 03`;
  message.textContent = steps[step];
  next.firstChild.textContent = step === 2 ? 'はじめから見る ' : '次の処理を見てみる ';
});
