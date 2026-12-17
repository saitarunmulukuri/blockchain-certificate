/**
 * LetterGlitch — React Bits Animated Letter Glitch Component.
 *
 * Canvas-based animated grid of characters with subtle color transitions,
 * vignette overlays, and reduced-motion support.
 *
 * Props:
 *  - glitchColors: array of hex color strings for flickering characters
 *  - className: optional CSS class for the outer container
 *  - glitchSpeed: interval in ms between glitch updates (default: 50)
 *  - centerVignette: boolean to apply center radial gradient (default: false)
 *  - outerVignette: boolean to apply outer edge radial gradient (default: true)
 *  - smooth: boolean for smooth color interpolation (default: true)
 *  - lightMode: boolean flag for light mode styling (default: false)
 *  - backgroundColor: canvas background fill color (default: "#040F25")
 *  - characters: string of characters to render in the grid
 */
import { useRef, useEffect, useCallback } from "react";

const DEFAULT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const DEFAULT_COLORS = ["#040F25", "#232830", "#007EA7"];

export default function LetterGlitch({
  glitchColors = DEFAULT_COLORS,
  className = "",
  glitchSpeed = 45,
  centerVignette = true,
  outerVignette = false,
  smooth = true,
  lightMode = false,
  backgroundColor = "#FFFFFF",
  characters = DEFAULT_CHARS,
}) {
  const canvasRef = useRef(null);
  const animationRef = useRef(null);
  const lettersRef = useRef([]);
  const gridRef = useRef({ columns: 0, rows: 0 });
  const contextRef = useRef(null);
  const lastGlitchTimeRef = useRef(Date.now());
  const resizeTimeoutRef = useRef(null);

  const fontSize = 15;
  const charWidth = 10;
  const charHeight = 20;

  const charList = characters.length > 0 ? characters : DEFAULT_CHARS;
  const colorList = glitchColors.length > 0 ? glitchColors : DEFAULT_COLORS;

  const getRandomChar = useCallback(() => {
    return charList[Math.floor(Math.random() * charList.length)];
  }, [charList]);

  const getRandomColor = useCallback(() => {
    return colorList[Math.floor(Math.random() * colorList.length)];
  }, [colorList]);

  const hexToRgb = useCallback((hex) => {
    if (!hex) return { r: 4, g: 15, b: 37 };
    const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
    const cleanHex = hex.replace(shorthandRegex, (_, r, g, b) => r + r + g + g + b + b);
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(cleanHex);
    return result
      ? {
          r: parseInt(result[1], 16),
          g: parseInt(result[2], 16),
          b: parseInt(result[3], 16),
        }
      : { r: 4, g: 15, b: 37 };
  }, []);

  const interpolateColor = useCallback((start, end, factor) => {
    const r = Math.round(start.r + (end.r - start.r) * factor);
    const g = Math.round(start.g + (end.g - start.g) * factor);
    const b = Math.round(start.b + (end.b - start.b) * factor);
    return `rgb(${r}, ${g}, ${b})`;
  }, []);

  const calculateGrid = useCallback((width, height) => {
    const columns = Math.ceil(width / charWidth);
    const rows = Math.ceil(height / charHeight);
    return { columns, rows };
  }, []);

  const initializeLetters = useCallback(
    (columns, rows) => {
      gridRef.current = { columns, rows };
      const totalLetters = columns * rows;
      lettersRef.current = Array.from({ length: totalLetters }, () => ({
        char: getRandomChar(),
        color: getRandomColor(),
        targetColor: getRandomColor(),
        colorProgress: 1,
      }));
    },
    [getRandomChar, getRandomColor]
  );

  const drawLetters = useCallback(() => {
    const ctx = contextRef.current;
    const canvas = canvasRef.current;
    if (!ctx || !canvas || lettersRef.current.length === 0) return;

    const rect = canvas.getBoundingClientRect();
    ctx.globalAlpha = 1.0;
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, rect.width, rect.height);

    ctx.font = `${fontSize}px monospace`;
    ctx.textBaseline = "top";

    // Target ~15–25% perceived visual intensity for dark characters on white background
    const isLightBg =
      lightMode ||
      backgroundColor.toLowerCase() === "#ffffff" ||
      backgroundColor.toLowerCase() === "#fff" ||
      backgroundColor.toLowerCase() === "white";
    ctx.globalAlpha = isLightBg ? 0.22 : 0.65;

    const { columns } = gridRef.current;
    const letters = lettersRef.current;

    for (let index = 0; index < letters.length; index++) {
      const letter = letters[index];
      const x = (index % columns) * charWidth;
      const y = Math.floor(index / columns) * charHeight;
      ctx.fillStyle = letter.color;
      ctx.fillText(letter.char, x, y);
    }
    ctx.globalAlpha = 1.0;
  }, [backgroundColor, lightMode]);

  const updateLetters = useCallback(() => {
    const letters = lettersRef.current;
    if (!letters || letters.length === 0) return;

    // Mutate ~6% of letters on each glitch pulse for active, controlled technical movement
    const updateCount = Math.max(1, Math.floor(letters.length * 0.06));

    for (let i = 0; i < updateCount; i++) {
      const index = Math.floor(Math.random() * letters.length);
      if (!letters[index]) continue;

      letters[index].char = getRandomChar();
      letters[index].targetColor = getRandomColor();

      if (!smooth) {
        letters[index].color = letters[index].targetColor;
        letters[index].colorProgress = 1;
      } else {
        letters[index].colorProgress = 0;
      }
    }
  }, [getRandomChar, getRandomColor, smooth]);

  const handleSmoothTransitions = useCallback(() => {
    let needsRedraw = false;
    const letters = lettersRef.current;

    for (let i = 0; i < letters.length; i++) {
      const letter = letters[i];
      if (letter.colorProgress < 1) {
        letter.colorProgress += 0.05;
        if (letter.colorProgress >= 1) {
          letter.colorProgress = 1;
          letter.color = letter.targetColor;
        } else {
          const startRgb = hexToRgb(letter.color);
          const endRgb = hexToRgb(letter.targetColor);
          letter.color = interpolateColor(startRgb, endRgb, letter.colorProgress);
        }
        needsRedraw = true;
      }
    }

    if (needsRedraw) {
      drawLetters();
    }
  }, [hexToRgb, interpolateColor, drawLetters]);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = parent.getBoundingClientRect();

    if (rect.width === 0 || rect.height === 0) return;

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      contextRef.current = ctx;
    }

    const { columns, rows } = calculateGrid(rect.width, rect.height);
    initializeLetters(columns, rows);
    drawLetters();
  }, [calculateGrid, initializeLetters, drawLetters]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    contextRef.current = canvas.getContext("2d");
    resizeCanvas();

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      // Draw static grid once and don't schedule animation frames
      drawLetters();
      return;
    }

    const animate = () => {
      const now = Date.now();
      if (now - lastGlitchTimeRef.current >= glitchSpeed) {
        updateLetters();
        drawLetters();
        lastGlitchTimeRef.current = now;
      }

      if (smooth) {
        handleSmoothTransitions();
      }

      animationRef.current = requestAnimationFrame(animate);
    };

    animationRef.current = requestAnimationFrame(animate);

    const handleResize = () => {
      clearTimeout(resizeTimeoutRef.current);
      resizeTimeoutRef.current = window.setTimeout(() => {
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current);
        }
        resizeCanvas();
        if (!prefersReducedMotion) {
          animationRef.current = requestAnimationFrame(animate);
        }
      }, 100);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      clearTimeout(resizeTimeoutRef.current);
      window.removeEventListener("resize", handleResize);
    };
  }, [glitchSpeed, smooth, resizeCanvas, updateLetters, drawLetters, handleSmoothTransitions]);

  // Derive hex background for vignette styling
  const bgRgb = hexToRgb(backgroundColor);
  const bgRgbStr = `${bgRgb.r}, ${bgRgb.g}, ${bgRgb.b}`;

  return (
    <div
      className={`relative w-full h-full overflow-hidden select-none pointer-events-none ${className}`}
      style={{ backgroundColor }}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />

      {/* Outer edge vignette: fades canvas into background edges */}
      {outerVignette && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle, rgba(${bgRgbStr}, 0) 55%, rgba(${bgRgbStr}, 0.85) 85%, rgba(${bgRgbStr}, 1) 100%)`,
          }}
        />
      )}

      {/* Center vignette: softens characters behind central content / login card */}
      {centerVignette && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle, rgba(${bgRgbStr}, 0.7) 0%, rgba(${bgRgbStr}, 0.25) 45%, rgba(${bgRgbStr}, 0) 75%)`,
          }}
        />
      )}
    </div>
  );
}
