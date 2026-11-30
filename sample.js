const button = document.getElementById('sample-cue');
const answer = document.getElementById('sample-answer');
button.addEventListener('click', () => {
  const showing = answer.hidden;
  answer.hidden = !showing;
  button.setAttribute('aria-expanded', String(showing));
  button.textContent = showing ? 'Hide sample cue' : 'Reveal sample cue';
  for (const id of ['prime-11', 'prime-17']) document.getElementById(id).classList.toggle('correct', showing);
});
