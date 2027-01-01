const COLORS = ["#ffd65c", "#ff5a4f", "#ff9ec4", "#fff3d6", "#7fe0c0"];
const SPARKS = 72;
export const burst = (width, height) => {
  const power = Math.min(width, height) / 800 + 0.6;
  const x = width * (0.12 + Math.random() * 0.76);
  const y = height * (0.12 + Math.random() * 0.38);
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  return Array.from({ length: SPARKS }, (_, i) => {
    const angle = (i / SPARKS) * Math.PI * 2;
    const speed = (1.4 + Math.random() * 3.8) * power;
    return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color };
  });
};

// Pure step: returns where a spark is after `dt` frames of 1/60 s.
export const move = (spark, dt) => ({
  ...spark,
  x: spark.x + spark.vx * dt,
  y: spark.y + spark.vy * dt,
  vx: spark.vx * 0.985 ** dt,
  vy: spark.vy * 0.985 ** dt + 0.035 * dt,
  life: spark.life - 0.011 * dt,
});

export const drawSparks = (ctx, sparks) => {
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  sparks.forEach((spark) => {
    ctx.globalAlpha = spark.life;
    ctx.strokeStyle = spark.color;
    ctx.beginPath();
    ctx.moveTo(spark.x, spark.y);
    ctx.lineTo(spark.x - spark.vx * 7, spark.y - spark.vy * 7);
    ctx.stroke();
    ctx.fillStyle = "#fff8e0";
    ctx.fillRect(spark.x - 1.6, spark.y - 1.6, 3.2, 3.2);
  });
  ctx.globalAlpha = 1;
};
