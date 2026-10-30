const loader = document.querySelector(".loader");
const loaderNumber = document.querySelector(".loader-number");
let progress = 0;

const loading = setInterval(() => {
  progress += Math.floor(Math.random() * 7) + 2;
  if (progress >= 100) {
    progress = 100;
    clearInterval(loading);
    setTimeout(() => loader.classList.add("hide"), 500);
  }
  loaderNumber.textContent = progress + "%";
}, 65);

const cursor = document.querySelector(".cursor");
const dot = document.querySelector(".cursor-dot");

let mouseX = innerWidth / 2;
let mouseY = innerHeight / 2;
let cursorX = mouseX;
let cursorY = mouseY;

window.addEventListener("mousemove", e => {
  mouseX = e.clientX;
  mouseY = e.clientY;
  dot.style.left = mouseX + "px";
  dot.style.top = mouseY + "px";
});

function animateCursor() {
  cursorX += (mouseX - cursorX) * .16;
  cursorY += (mouseY - cursorY) * .16;
  cursor.style.left = cursorX + "px";
  cursor.style.top = cursorY + "px";
  requestAnimationFrame(animateCursor);
}
animateCursor();

document.querySelectorAll("a,button,.skill-row,.project-card").forEach(el => {
  el.addEventListener("mouseenter", () => cursor.classList.add("active"));
  el.addEventListener("mouseleave", () => cursor.classList.remove("active"));
});

const creative = document.querySelector(".creative");
let waveStrength = 0;

creative.addEventListener("mousemove", e => {
  const rect = creative.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width;
  const y = (e.clientY - rect.top) / rect.height;

  const shiftX = (x - .5) * 18;
  const shiftY = (y - .5) * 15;

  creative.style.transform =
    `scaleY(1.08) translate(${shiftX}px,${shiftY}px) skewX(${(x-.5)*5}deg)`;

  creative.style.textShadow =
    `${(x-.5)*9}px ${Math.sin(x*8)*5}px 0 rgba(160,135,90,.22),
     ${Math.sin(y*9)*-7}px ${(y-.5)*7}px 0 rgba(0,0,0,.12)`;
});

creative.addEventListener("mouseleave", () => {
  creative.style.transform = "scaleY(1.08)";
  creative.style.textShadow = "none";
});

const menuBtn = document.querySelector(".menu-btn");
const nav = document.querySelector(".navigation nav");

menuBtn.addEventListener("click", () => {
  nav.classList.toggle("open");
});

nav.querySelectorAll("a").forEach(link => {
  link.addEventListener("click", () => nav.classList.remove("open"));
});

const revealElements = document.querySelectorAll(
  ".portrait-card,.about-content,.skill-row,.project-card,.journal-item"
);

const revealObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add("visible");
      revealObserver.unobserve(entry.target);
    }
  });
}, {threshold:.12});

revealElements.forEach(el => {
  el.style.opacity = "0";
  el.style.transform = "translateY(25px)";
  el.style.transition = "opacity .8s ease, transform .8s ease";
  revealObserver.observe(el);
});

const revealStyle = document.createElement("style");
revealStyle.textContent = `
.visible{opacity:1!important;transform:translateY(0)!important}
`;
document.head.appendChild(revealStyle);

document.querySelectorAll(".project-card").forEach(card => {
  card.addEventListener("mousemove", e => {
    const rect = card.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - .5;
    const y = (e.clientY - rect.top) / rect.height - .5;
    const visual = card.querySelector(".project-visual");
    visual.style.transform =
      `perspective(900px) rotateX(${y*-3}deg) rotateY(${x*3}deg) scale(.99)`;
  });

  card.addEventListener("mouseleave", () => {
    card.querySelector(".project-visual").style.transform = "";
  });
});

document.querySelectorAll(".skill-row").forEach(row => {
  row.addEventListener("mousemove", e => {
    const rect = row.getBoundingClientRect();
    const x = e.clientX - rect.left;
    row.style.background =
      `radial-gradient(circle at ${x}px 50%,#29251c 0%,#151515 45%,transparent 85%)`;
  });

  row.addEventListener("mouseleave", () => {
    row.style.background = "";
  });
});
