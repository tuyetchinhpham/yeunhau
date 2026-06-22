"use client";

import { useState, useEffect, useRef } from "react";

export default function Home() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Authentication State
  const [pin, setPin] = useState("");
  const [authError, setAuthError] = useState("");

  // App States
  const [anniversaries, setAnniversaries] = useState([]);
  const [messages, setMessages] = useState([]);
  
  // Reward & Punishment State
  const [heartLevel, setHeartLevel] = useState(0);
  const [bombLevel, setBombLevel] = useState(0);
  const [lastHeartClicker, setLastHeartClicker] = useState("");
  const [lastBombClicker, setLastBombClicker] = useState("");
  const [heartClicksUser1, setHeartClicksUser1] = useState(0);
  const [heartClicksUser2, setHeartClicksUser2] = useState(0);
  const [bombClicksUser1, setBombClicksUser1] = useState(0);
  const [bombClicksUser2, setBombClicksUser2] = useState(0);

  // Pool management states
  const [rewardsPool, setRewardsPool] = useState([]);
  const [punishmentsPool, setPunishmentsPool] = useState([]);
  const [newReward, setNewReward] = useState("");
  const [newPunishment, setNewPunishment] = useState("");
  const [showPoolManager, setShowPoolManager] = useState(false);

  // Form States
  const [messageContent, setMessageContent] = useState("");
  const [sendTelegram, setSendTelegram] = useState(true);
  const [sendEmail, setSendEmail] = useState(false);

  // Milestone Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editId, setEditId] = useState(null);
  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneDate, setMilestoneDate] = useState("");
  const [milestoneIcon, setMilestoneIcon] = useState("💖");

  // Visual Effects
  const [toastMessage, setToastMessage] = useState("");
  const [shakeScreen, setShakeScreen] = useState(false);
  
  // Screen-wide canvas for particle explosions
  const canvasRef = useRef(null);
  const particles = useRef([]);
  const animationFrameId = useRef(null);

  // Canvas refs for local falling animations
  const heartCanvasRef = useRef(null);
  const bombCanvasRef = useRef(null);

  // Lists of local falling particles inside Heart & Bomb
  const heartParticles = useRef([]);
  const bombParticles = useRef([]);

  // Target slots for Heart particles inside the heart mask
  const heartSlots = [
    { x: 75, y: 122 },
    { x: 58, y: 108 },
    { x: 92, y: 108 },
    { x: 75, y: 96 },
    { x: 42, y: 92 },
    { x: 108, y: 92 },
    { x: 55, y: 74 },
    { x: 95, y: 74 },
    { x: 75, y: 64 },
    { x: 75, y: 46 }
  ];

  // Target slots for Bomb particles inside the bomb mask
  const bombSlots = [
    { x: 75, y: 118 },
    { x: 54, y: 108 },
    { x: 96, y: 108 },
    { x: 75, y: 96 },
    { x: 42, y: 86 },
    { x: 108, y: 86 },
    { x: 75, y: 76 },
    { x: 56, y: 66 },
    { x: 94, y: 66 },
    { x: 75, y: 55 }
  ];

  // Keep track of levels to sync background animations during polling
  const prevHeartLevel = useRef(0);
  const prevBombLevel = useRef(0);

  // Show toast notification helper
  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4500); // slightly longer to read random rewards
  };

  // Check auth status on load
  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch("/api/auth/me");
        if (res.ok) {
          const data = await res.json();
          if (data.authenticated) {
            setIsAuthenticated(true);
            setUser(data.user);
          }
        }
      } catch (err) {
        console.error("Auth check failed:", err);
      } finally {
        setLoading(false);
      }
    }
    checkAuth();
  }, []);

  // Fetch application data
  const fetchData = async () => {
    if (!isAuthenticated) return;
    try {
      // Fetch Anniversaries
      const resAnniv = await fetch("/api/anniversaries");
      if (resAnniv.ok) {
        const data = await resAnniv.json();
        setAnniversaries(data.anniversaries || []);
      }

      // Fetch Messages
      const resMsg = await fetch("/api/messages");
      if (resMsg.ok) {
        const data = await resMsg.json();
        setMessages(data.messages || []);
      }

      // Fetch Reward & Punishment Pools
      const resRewards = await fetch("/api/rewards");
      if (resRewards.ok) {
        const data = await resRewards.json();
        setRewardsPool(data.rewards || []);
      }
      const resPunishments = await fetch("/api/punishments");
      if (resPunishments.ok) {
        const data = await resPunishments.json();
        setPunishmentsPool(data.punishments || []);
      }

      // Fetch Reward & Punishment Levels + Clicks
      const resRp = await fetch("/api/reward-punishment");
      if (resRp.ok) {
        const data = await resRp.json();
        
        const newHeart = data.heart_level;
        const newBomb = data.bomb_level;

        // If level reset from high to 0 during polling (partner clicked last 10%), trigger the animation for the other user
        if (newHeart === 0 && prevHeartLevel.current >= 80) {
          triggerHeartExplosion();
          heartParticles.current = []; // Reset falling particles
        }
        if (newBomb === 0 && prevBombLevel.current >= 80) {
          triggerBombExplosion();
          triggerScreenShake();
          bombParticles.current = []; // Reset falling particles
        }

        setHeartLevel(newHeart);
        setBombLevel(newBomb);
        setLastHeartClicker(data.last_heart_clicker);
        setLastBombClicker(data.last_bomb_clicker);
        setHeartClicksUser1(data.heart_clicks_user1 || 0);
        setHeartClicksUser2(data.heart_clicks_user2 || 0);
        setBombClicksUser1(data.bomb_clicks_user1 || 0);
        setBombClicksUser2(data.bomb_clicks_user2 || 0);

        prevHeartLevel.current = newHeart;
        prevBombLevel.current = newBomb;
      }
    } catch (err) {
      console.error("Error fetching data:", err);
    }
  };

  // Trigger data fetching on auth and setup polling
  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
      const interval = setInterval(fetchData, 4000); // Poll every 4 seconds
      return () => clearInterval(interval);
    }
  }, [isAuthenticated]);

  // Local card drawing canvas render loop
  useEffect(() => {
    if (!isAuthenticated) return;

    let active = true;

    // Helper functions for canvas shapes
    const pathHeart = (ctx, x, y, size) => {
      ctx.beginPath();
      ctx.moveTo(x, y - size * 0.25);
      ctx.bezierCurveTo(x + size * 0.45, y - size * 0.7, x + size * 0.9, y - size * 0.25, x + size * 0.9, y + size * 0.15);
      ctx.bezierCurveTo(x + size * 0.9, y + size * 0.5, x + size * 0.45, y + size * 0.8, x, y + size * 0.95);
      ctx.bezierCurveTo(x - size * 0.45, y + size * 0.8, x - size * 0.9, y + size * 0.5, x - size * 0.9, y + size * 0.15);
      ctx.bezierCurveTo(x - size * 0.9, y - size * 0.25, x - size * 0.45, y - size * 0.7, x, y - size * 0.25);
      ctx.closePath();
    };

    const pathBomb = (ctx, x, y, radius) => {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.rect(x - radius * 0.2, y - radius - 6, radius * 0.4, 6);
    };

    const drawSmallHeart = (ctx, x, y, size, color) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size / 30, size / 30);
      ctx.fillStyle = color;
      
      // Glow on full
      if (heartLevel >= 90) {
        ctx.shadowBlur = 5;
        ctx.shadowColor = "#ffffff";
      }

      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.bezierCurveTo(3, -10, 10, -6, 10, 0);
      ctx.bezierCurveTo(10, 6, 3, 12, 0, 15);
      ctx.bezierCurveTo(-3, 12, -10, 6, -10, 0);
      ctx.bezierCurveTo(-10, -6, -3, -10, 0, -6);
      ctx.fill();
      ctx.restore();
    };

    const drawSmallBomb = (ctx, x, y, size, color) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, Math.PI * 2);
      ctx.fill();
      
      // Draw fuse neck & wire
      ctx.fillRect(-size * 0.3, -size * 1.2, size * 0.6, size * 0.3);
      ctx.strokeStyle = "#885533";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -size * 1.2);
      ctx.quadraticCurveTo(size * 0.4, -size * 1.6, size * 0.6, -size * 1.4);
      ctx.stroke();

      // Sparkle
      ctx.fillStyle = "#ffcc00";
      ctx.beginPath();
      ctx.arc(size * 0.6, -size * 1.4, 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const tick = () => {
      if (!active) return;

      // 1. Draw Heart Canvas
      const heartCanvas = heartCanvasRef.current;
      if (heartCanvas) {
        const ctx = heartCanvas.getContext("2d");
        const w = 150;
        const h = 150;
        
        ctx.clearRect(0, 0, w, h);

        // Draw big empty heart container
        ctx.save();
        ctx.shadowBlur = heartLevel >= 90 ? 20 : 4;
        ctx.shadowColor = heartLevel >= 90 ? "rgba(255, 77, 109, 0.95)" : "rgba(255, 143, 163, 0.2)";
        
        pathHeart(ctx, 75, 75, 60);
        ctx.strokeStyle = heartLevel >= 90 ? "#ff4d6d" : "#c2c2c2";
        ctx.lineWidth = 4;
        ctx.fillStyle = heartLevel >= 90 ? "rgba(255, 235, 238, 0.9)" : "rgba(240, 240, 240, 0.35)";
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        const targetCount = Math.floor(heartLevel / 10);

        if (heartParticles.current.length > targetCount) {
          heartParticles.current = heartParticles.current.slice(0, targetCount);
        }

        while (heartParticles.current.length < targetCount) {
          const idx = heartParticles.current.length;
          const slot = heartSlots[idx];
          heartParticles.current.push({
            x: 75,
            y: 15,
            targetX: slot.x,
            targetY: slot.y,
            vx: (slot.x - 75) / 20,
            vy: 0,
            isFalling: true,
            size: 15,
            color: "#ff4d6d"
          });
        }

        heartParticles.current.forEach((p) => {
          if (p.isFalling) {
            p.vy += 0.4;
            p.y += p.vy;
            p.x += p.vx;

            if (p.y >= p.targetY) {
              p.y = p.targetY;
              p.x = p.targetX;
              p.isFalling = false;
            }
          }
          drawSmallHeart(ctx, p.x, p.y, p.size, p.color);
        });
      }

      // 2. Draw Bomb Canvas
      const bombCanvas = bombCanvasRef.current;
      if (bombCanvas) {
        const ctx = bombCanvas.getContext("2d");
        const w = 150;
        const h = 150;

        ctx.clearRect(0, 0, w, h);

        // Draw fuse wire
        ctx.save();
        ctx.strokeStyle = "#885533";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(75, 40);
        ctx.quadraticCurveTo(100, 20, 110, 25);
        ctx.stroke();

        if (bombLevel >= 80) {
          ctx.fillStyle = "#ffcc00";
          ctx.shadowBlur = 10;
          ctx.shadowColor = "#ffcc00";
          ctx.beginPath();
          ctx.arc(110 + (Math.random() - 0.5) * 4, 25 + (Math.random() - 0.5) * 4, 5 + Math.random() * 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Draw big empty bomb container
        ctx.save();
        if (bombLevel >= 80) {
          ctx.translate((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3);
        }

        pathBomb(ctx, 75, 85, 45);
        ctx.strokeStyle = bombLevel >= 80 ? "#ff4d6d" : "#c2c2c2";
        ctx.lineWidth = 4;
        ctx.fillStyle = bombLevel >= 80 ? "rgba(100, 50, 50, 0.4)" : "rgba(240, 240, 240, 0.35)";
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        const targetCount = Math.floor(bombLevel / 10);

        if (bombParticles.current.length > targetCount) {
          bombParticles.current = bombParticles.current.slice(0, targetCount);
        }

        while (bombParticles.current.length < targetCount) {
          const idx = bombParticles.current.length;
          const slot = bombSlots[idx];
          bombParticles.current.push({
            x: 75,
            y: 15,
            targetX: slot.x,
            targetY: slot.y,
            vx: (slot.x - 75) / 20,
            vy: 0,
            isFalling: true,
            size: 9,
            color: "#333333"
          });
        }

        bombParticles.current.forEach((p) => {
          if (p.isFalling) {
            p.vy += 0.4;
            p.y += p.vy;
            p.x += p.vx;

            if (p.y >= p.targetY) {
              p.y = p.targetY;
              p.x = p.targetX;
              p.isFalling = false;
            }
          }
          drawSmallBomb(ctx, p.x, p.y, p.size, p.color);
        });
      }

      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);

    return () => {
      active = false;
    };
  }, [isAuthenticated, heartLevel, bombLevel]);

  // PIN Pad clicks handler
  const handlePinClick = (num) => {
    if (pin.length < 4) {
      const newPin = pin + num;
      setPin(newPin);
      if (newPin.length === 4) {
        submitLogin(newPin);
      }
    }
  };

  const handlePinDelete = () => {
    setPin(pin.slice(0, -1));
  };

  const handlePinClear = () => {
    setPin("");
  };

  const submitLogin = async (enteredPin) => {
    setAuthError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: enteredPin }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setUser(data.user);
        setIsAuthenticated(true);
        showToast(`Chào mừng ${data.user.name} iu quay trở lại! 💖`);
      } else {
        setAuthError(data.error || "Mật mã không đúng rồi bé ơi! ❌");
        setPin("");
      }
    } catch (err) {
      setAuthError("Lỗi hệ thống khi đăng nhập.");
      setPin("");
    }
  };

  const handleLogout = async () => {
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (res.ok) {
        setIsAuthenticated(false);
        setUser(null);
        setPin("");
      }
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  // Submit message handler
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!messageContent.trim()) return;

    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: messageContent,
          sendTelegram,
          sendEmail,
        }),
      });

      if (res.ok) {
        setMessageContent("");
        showToast("Đã gửi lời nhắn ngọt ngào! 💌");
        fetchData();
      } else {
        const errData = await res.json();
        showToast(errData.error || "Không thể gửi thư.");
      }
    } catch (err) {
      showToast("Lỗi kết nối khi gửi thư.");
    }
  };

  // Nudge handler
  const handleNudge = async () => {
    try {
      const res = await fetch("/api/nudge", { method: "POST" });
      if (res.ok) {
        showToast("Đã rung chuông báo nhớ đến bé kia! 🔔");
        fetchData();
      } else {
        showToast("Không thể gửi chuông nhớ.");
      }
    } catch (err) {
      showToast("Lỗi kết nối khi gửi chuông nhớ.");
    }
  };

  // Reward Punishment click handler
  const handleRpClick = async (type) => {
    try {
      const res = await fetch("/api/reward-punishment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      });

      if (res.ok) {
        const data = await res.json();
        if (type === "heart") {
          setHeartLevel(data.level);
          setLastHeartClicker(data.last_clicker);
          prevHeartLevel.current = data.level;
          if (data.triggerEffect) {
            triggerHeartExplosion();
            heartParticles.current = [];
            showToast(`🎁 QUÀ TẶNG: "${data.reward}" dành cho ${data.recipient}! 🎉`);
          }
        } else {
          setBombLevel(data.level);
          setLastBombClicker(data.last_clicker);
          prevBombLevel.current = data.level;
          if (data.triggerEffect) {
            triggerBombExplosion();
            triggerScreenShake();
            bombParticles.current = [];
            showToast(`💀 HÌNH PHẠT: "${data.reward}" dành cho ${data.recipient}! 💣`);
          }
        }
        fetchData();
      }
    } catch (err) {
      console.error("RP update failed:", err);
    }
  };

  // Screen shake animation trigger
  const triggerScreenShake = () => {
    setShakeScreen(true);
    setTimeout(() => setShakeScreen(false), 500);
  };

  // Canvas particle logic
  const triggerHeartExplosion = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;

    for (let i = 0; i < 80; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 8;
      particles.current.push({
        x: centerX,
        y: centerY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (1 + Math.random() * 3),
        size: 15 + Math.random() * 20,
        opacity: 1.2,
        fade: 0.01 + Math.random() * 0.015,
        type: "heart",
        color: `hsl(${340 + Math.random() * 30}, 100%, ${70 + Math.random() * 15}%)`,
      });
    }
    startAnimationLoop();
  };

  const triggerBombExplosion = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;

    for (let i = 0; i < 90; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 14;
      particles.current.push({
        x: centerX,
        y: centerY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 15 + Math.random() * 25,
        opacity: 1,
        fade: 0.015 + Math.random() * 0.02,
        type: "smoke",
        color: `hsl(${10 + Math.random() * 35}, 100%, ${50 + Math.random() * 20}%)`,
      });
    }

    particles.current.push({
      x: centerX,
      y: centerY,
      vx: 0,
      vy: -1.5,
      size: 55,
      opacity: 1.8,
      fade: 0.015,
      type: "text",
      text: "BOOM! 💥💣",
      color: "#ff3355",
    });

    startAnimationLoop();
  };

  const startAnimationLoop = () => {
    if (animationFrameId.current) return;

    const tick = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let active = false;
      particles.current = particles.current.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.opacity -= p.fade;

        if (p.type === "heart") {
          p.vy += 0.04; // gravity
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(p.size / 30, p.size / 30);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = Math.max(0, p.opacity);
          ctx.beginPath();
          ctx.moveTo(0, -8);
          ctx.bezierCurveTo(4, -13, 13, -8, 13, 0);
          ctx.bezierCurveTo(13, 8, 4, 16, 0, 20);
          ctx.bezierCurveTo(-4, 16, -13, 8, -13, 0);
          ctx.bezierCurveTo(-13, -8, -4, -13, 0, -8);
          ctx.fill();
          ctx.restore();
        } else if (p.type === "smoke") {
          p.vx *= 0.96;
          p.vy *= 0.96;
          p.size += 0.4;
          ctx.save();
          ctx.fillStyle = p.color;
          ctx.globalAlpha = Math.max(0, p.opacity);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.type === "text") {
          ctx.save();
          ctx.font = `bold ${p.size}px var(--font-quicksand), sans-serif`;
          ctx.fillStyle = p.color;
          ctx.textAlign = "center";
          ctx.globalAlpha = Math.max(0, Math.min(1, p.opacity));
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 5;
          ctx.strokeText(p.text, p.x, p.y);
          ctx.fillText(p.text, p.x, p.y);
          ctx.restore();
        }

        if (p.opacity > 0) {
          active = true;
          return true;
        }
        return false;
      });

      if (active) {
        animationFrameId.current = requestAnimationFrame(tick);
      } else {
        animationFrameId.current = null;
      }
    };

    animationFrameId.current = requestAnimationFrame(tick);
  };

  // Add/Edit Milestone
  const handleSubmitMilestone = async (e) => {
    e.preventDefault();
    if (!milestoneTitle || !milestoneDate) return;

    try {
      const url = isEditMode ? `/api/anniversaries/${editId}` : "/api/anniversaries";
      const method = isEditMode ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: milestoneTitle,
          date: milestoneDate,
          icon: milestoneIcon,
        }),
      });

      if (res.ok) {
        resetMilestoneForm();
        showToast(isEditMode ? "Đã cập nhật ngày kỷ niệm! 📝" : "Đã lưu ngày kỷ niệm ngọt ngào! 🎉");
        fetchData();
      } else {
        const errData = await res.json();
        showToast(errData.error || "Lỗi khi cập nhật ngày kỷ niệm.");
      }
    } catch (err) {
      showToast("Lỗi kết nối.");
    }
  };

  const handleEditClick = (anniv) => {
    setIsEditMode(true);
    setEditId(anniv.id);
    setMilestoneTitle(anniv.title);
    setMilestoneDate(anniv.date);
    setMilestoneIcon(anniv.icon || "💖");
    setIsModalOpen(true);
  };

  const handleCreateClick = () => {
    setIsEditMode(false);
    setEditId(null);
    setMilestoneTitle("");
    setMilestoneDate("");
    setMilestoneIcon("💖");
    setIsModalOpen(true);
  };

  const resetMilestoneForm = () => {
    setMilestoneTitle("");
    setMilestoneDate("");
    setMilestoneIcon("💖");
    setIsEditMode(false);
    setEditId(null);
    setIsModalOpen(false);
  };

  const handleDeleteMilestone = async (id) => {
    if (!confirm("Anh/Chị có chắc chắn muốn xóa ngày kỷ niệm này không? 🥺")) return;
    try {
      const res = await fetch(`/api/anniversaries/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        showToast("Đã xóa ngày kỷ niệm.");
        fetchData();
      } else {
        const errData = await res.json();
        showToast(errData.error || "Không thể xóa ngày kỷ niệm này.");
      }
    } catch (err) {
      showToast("Không thể kết nối.");
    }
  };

  // Add/Delete Rewards & Punishments
  const handleAddReward = async (e) => {
    e.preventDefault();
    if (!newReward.trim()) return;
    try {
      const res = await fetch("/api/rewards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newReward }),
      });
      if (res.ok) {
        setNewReward("");
        showToast("Đã thêm món quà mới vào kho! 🎁");
        fetchData();
      }
    } catch (err) {
      showToast("Lỗi kết nối.");
    }
  };

  const handleDeleteReward = async (id) => {
    try {
      const res = await fetch(`/api/rewards/${id}`, { method: "DELETE" });
      if (res.ok) {
        showToast("Đã xóa món quà.");
        fetchData();
      }
    } catch (err) {
      showToast("Lỗi kết nối.");
    }
  };

  const handleAddPunishment = async (e) => {
    e.preventDefault();
    if (!newPunishment.trim()) return;
    try {
      const res = await fetch("/api/punishments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newPunishment }),
      });
      if (res.ok) {
        setNewPunishment("");
        showToast("Đã thêm hình phạt mới vào kho! 💀");
        fetchData();
      }
    } catch (err) {
      showToast("Lỗi kết nối.");
    }
  };

  const handleDeletePunishment = async (id) => {
    try {
      const res = await fetch(`/api/punishments/${id}`, { method: "DELETE" });
      if (res.ok) {
        showToast("Đã xóa hình phạt.");
        fetchData();
      }
    } catch (err) {
      showToast("Lỗi kết nối.");
    }
  };

  // Calculate days together from the "Ngày chúng mình chính thức bên nhau" anniversary
  const getDaysTogether = () => {
    const mainAnniv = anniversaries.find((a) => a.title === "Ngày chúng mình chính thức bên nhau");
    if (!mainAnniv) return 0;
    const diffTime = new Date().getTime() - new Date(mainAnniv.date).getTime();
    const days = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    return days >= 0 ? days : 0;
  };

  // Calculate VS relative percentages for progress bars
  const getVsPct = (clicks1, clicks2) => {
    const sum = clicks1 + clicks2;
    if (sum === 0) return 50;
    return Math.round((clicks1 / sum) * 100);
  };

  if (loading) {
    return (
      <div className="login-wrapper">
        <h2 style={{ color: "#ff8fa3" }}>Đang tải yêu thương... 💖</h2>
      </div>
    );
  }

  // LOGIN VIEW
  if (!isAuthenticated) {
    return (
      <div className="login-wrapper">
        <div className="bg-bubbles">
          <div className="bg-bubble" style={{ left: "10%", width: "80px", height: "80px", animationDelay: "0s", animationDuration: "18s" }}></div>
          <div className="bg-bubble" style={{ left: "30%", width: "50px", height: "50px", animationDelay: "3s", animationDuration: "13s" }}></div>
          <div className="bg-bubble" style={{ left: "55%", width: "90px", height: "90px", animationDelay: "1s", animationDuration: "20s" }}></div>
          <div className="bg-bubble" style={{ left: "80%", width: "60px", height: "60px", animationDelay: "5s", animationDuration: "15s" }}></div>
        </div>

        <div className="glass-card login-card">
          <h1 className="logo" style={{ justifyContent: "center", marginBottom: "10px" }}>
            Yêu Nhau <span className="logo-animation">💖</span>
          </h1>
          <p style={{ fontSize: "14px", color: "#9c7b84", marginBottom: "20px" }}>
            Hãy nhập mã PIN bí mật của hai bạn
          </p>

          <div className="pin-display">
            {[0, 1, 2, 3].map((index) => (
              <div
                key={index}
                className={`pin-dot ${pin.length > index ? "filled" : ""}`}
              />
            ))}
          </div>

          {authError && (
            <p style={{ color: "#ff4d6d", fontSize: "14px", fontWeight: "600", marginBottom: "15px" }}>
              {authError}
            </p>
          )}

          <div className="pin-pad">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
              <button
                key={num}
                className="pin-btn"
                onClick={() => handlePinClick(String(num))}
              >
                {num}
              </button>
            ))}
            <button className="pin-btn" style={{ fontSize: "14px" }} onClick={handlePinClear}>
              Xóa
            </button>
            <button className="pin-btn" onClick={() => handlePinClick("0")}>
              0
            </button>
            <button className="pin-btn" style={{ fontSize: "14px" }} onClick={handlePinDelete}>
              ⌫
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Find the primary anniversary to display at the top of the timeline
  const primaryAnniv = anniversaries.find((a) => a.title === "Ngày chúng mình chính thức bên nhau");
  const otherAnniversaries = anniversaries.filter((a) => a.title !== "Ngày chúng mình chính thức bên nhau");

  // MAIN DASHBOARD VIEW
  return (
    <div className={`container ${shakeScreen ? "screen-shake" : ""}`}>
      {/* Toast Alert Popups */}
      {toastMessage && <div className="toast-msg">{toastMessage}</div>}

      {/* Floating Sparkles Canvas */}
      <canvas ref={canvasRef} className="sparkle-canvas" />

      {/* Floating background bubbles */}
      <div className="bg-bubbles">
        <div className="bg-bubble" style={{ left: "8%", width: "80px", height: "80px", animationDelay: "0s", animationDuration: "18s" }}></div>
        <div className="bg-bubble" style={{ left: "22%", width: "40px", height: "40px", animationDelay: "2s", animationDuration: "12s" }}></div>
        <div className="bg-bubble" style={{ left: "38%", width: "100px", height: "100px", animationDelay: "4s", animationDuration: "22s" }}></div>
        <div className="bg-bubble" style={{ left: "52%", width: "60px", height: "60px", animationDelay: "0s", animationDuration: "15s" }}></div>
        <div className="bg-bubble" style={{ left: "68%", width: "80px", height: "80px", animationDelay: "6s", animationDuration: "16s" }}></div>
        <div className="bg-bubble" style={{ left: "82%", width: "45px", height: "45px", animationDelay: "3s", animationDuration: "10s" }}></div>
        <div className="bg-bubble" style={{ left: "92%", width: "90px", height: "90px", animationDelay: "1s", animationDuration: "20s" }}></div>
      </div>

      {/* Header */}
      <header className="glass-card dashboard-header">
        <h1 className="logo">
          Yêu Nhau <span className="logo-animation">💖</span>
        </h1>
        <div className="user-profile">
          <div className="user-tag">
            Bé iu: <strong>{user.name}</strong> 
          </div>
          <button className="cute-btn secondary" style={{ padding: "8px 16px", fontSize: "14px" }} onClick={handleLogout}>
            Đăng xuất 🚪
          </button>
        </div>
      </header>

      {/* Grid Layout */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "25px" }} className="rp-container">
        
        {/* LEFT COLUMN: Days Counter, Bell, Reward/Punishment */}
        <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>
          
          {/* Anniversary Day Counter */}
          <section className="glass-card anniversary-tracker">
            <h2 style={{ fontSize: "18px", fontWeight: "600" }}>Chúng mình đã bên nhau</h2>
            <div className="days-count">{getDaysTogether()} ngày</div>
            <p style={{ fontSize: "14px", color: "#9c7b84" }}>
              Và ngàn ngọn nến yêu thương lung linh ✨
            </p>
            <div style={{ marginTop: "15px" }}>
              <button className="cute-btn" onClick={handleCreateClick}>
                Thêm Ngày Lễ Của Hai Bạn 🌹
              </button>
            </div>

            {/* Anniversary list */}
            <div className="upcoming-list">
              <h3 style={{ fontSize: "15px", fontWeight: "700", marginBottom: "5px" }}>Sự kiện quan trọng:</h3>
              
              {/* Render Primary Anniversary */}
              {primaryAnniv && (
                <div className="upcoming-item" style={{ background: "rgba(255, 235, 238, 0.9)", border: "2px solid #ff758f" }}>
                  <div className="upcoming-item-left">
                    <span style={{ fontSize: "20px" }}>{primaryAnniv.icon || "🌹"}</span>
                    <div>
                      <div style={{ fontWeight: "700", fontSize: "14px", color: "#d81b60" }}>{primaryAnniv.title}</div>
                      <div style={{ fontSize: "12px", color: "#9c7b84" }}>
                        {new Date(primaryAnniv.date).toLocaleDateString("vi-VN", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                        })} (Ngày chính)
                      </div>
                    </div>
                  </div>
                  <button
                    className="delete-milestone-btn"
                    onClick={() => handleEditClick(primaryAnniv)}
                    title="Sửa ngày chính"
                    style={{ color: "#d81b60" }}
                  >
                    ✏️
                  </button>
                </div>
              )}

              {/* Render Other Anniversaries */}
              {otherAnniversaries.map((anniv) => (
                <div key={anniv.id} className="upcoming-item">
                  <div className="upcoming-item-left">
                    <span style={{ fontSize: "20px" }}>{anniv.icon}</span>
                    <div>
                      <div style={{ fontWeight: "600", fontSize: "14px" }}>{anniv.title}</div>
                      <div style={{ fontSize: "12px", color: "#9c7b84" }}>
                        {new Date(anniv.date).toLocaleDateString("vi-VN", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                        })}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "6px" }}>
                    <button
                      className="delete-milestone-btn"
                      onClick={() => handleEditClick(anniv)}
                      title="Sửa kỷ niệm"
                    >
                      ✏️
                    </button>
                    <button
                      className="delete-milestone-btn"
                      onClick={() => handleDeleteMilestone(anniv.id)}
                      title="Xóa kỷ niệm"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Nudge Remember Button */}
          <section className="glass-card nudge-panel">
            <h3 style={{ fontSize: "16px", fontWeight: "700" }}>Chuông Nhớ Nhung 🔔</h3>
            <p style={{ fontSize: "13px", color: "#9c7b84" }}>
              Đang nhớ bé kia? Ấn vào đây để gửi thông báo tức thì!
            </p>
            <button className="nudge-btn" onClick={handleNudge}>
              💖
            </button>
          </section>

          {/* Premium Reward & Punishment Canvas Widget */}
          <section className="glass-card">
            <h2 style={{ fontSize: "18px", fontWeight: "700", marginBottom: "15px", textAlign: "center" }}>
              Thưởng phạt đôi ta 🎁🔨
            </h2>
            <div className="rp-container">
              
              {/* Heart Canvas Clicker */}
              <div className="rp-card premium-rp-card">
                <h3>Tặng Tim 💖</h3>
                <p style={{ fontSize: "11px", color: "#9c7b84" }}>Click nạp tim nhỏ rơi vào</p>
                <div className="interactive-icon-container">
                  <canvas
                    ref={heartCanvasRef}
                    width={150}
                    height={150}
                    onClick={() => handleRpClick("heart")}
                    style={{ cursor: "pointer" }}
                  />
                </div>
                <div style={{ fontWeight: "800", color: "#ff4d6d", fontSize: "18px" }}>{heartLevel}%</div>
                
                {/* VS Comparison Bar */}
                <div className="vs-bar-container">
                  <div className="vs-names">
                    <span>Chingoaniu ({heartClicksUser1})</span>
                    <span>Mạnh ({heartClicksUser2})</span>
                  </div>
                  <div className="vs-progress-track">
                    <div className="vs-progress-user1" style={{ width: `${getVsPct(heartClicksUser1, heartClicksUser2)}%` }} />
                    <div className="vs-progress-user2" style={{ width: `${100 - getVsPct(heartClicksUser1, heartClicksUser2)}%` }} />
                  </div>
                </div>
                
                <div className="last-action-text" style={{ fontSize: "11px", marginTop: "12px" }}>
                  {lastHeartClicker && `Gần nhất: ${lastHeartClicker}`}
                </div>
              </div>

              {/* Bomb Canvas Clicker */}
              <div className="rp-card premium-rp-card bomb">
                <h3>Phạt Bom 💣</h3>
                <p style={{ fontSize: "11px", color: "#9c7b84" }}>Click ném bom nhỏ rơi vào</p>
                <div className="interactive-icon-container">
                  <canvas
                    ref={bombCanvasRef}
                    width={150}
                    height={150}
                    onClick={() => handleRpClick("bomb")}
                    style={{ cursor: "pointer" }}
                  />
                </div>
                <div style={{ fontWeight: "800", color: "#555", fontSize: "18px" }}>{bombLevel}%</div>
                
                {/* VS Comparison Bar */}
                <div className="vs-bar-container">
                  <div className="vs-names">
                    <span>Chingoaniu ({bombClicksUser1})</span>
                    <span>Mạnh ({bombClicksUser2})</span>
                  </div>
                  <div className="vs-progress-track">
                    <div className="vs-progress-user1" style={{ width: `${getVsPct(bombClicksUser1, bombClicksUser2)}%` }} />
                    <div className="vs-progress-user2" style={{ width: `${100 - getVsPct(bombClicksUser1, bombClicksUser2)}%` }} />
                  </div>
                </div>

                <div className="last-action-text" style={{ fontSize: "11px", marginTop: "12px" }}>
                  {lastBombClicker && `Gần nhất: ${lastBombClicker}`}
                </div>
              </div>

            </div>

            {/* Collapsible Pool Manager Section */}
            <div className="pool-manager-header" onClick={() => setShowPoolManager(!showPoolManager)}>
              <span>Quản lý kho quà thưởng & hình phạt ⚙️</span>
              <span>{showPoolManager ? "▼" : "▶"}</span>
            </div>

            {showPoolManager && (
              <div className="pool-manager-content">
                
                {/* Rewards Column */}
                <div className="pool-column">
                  <h4 style={{ fontWeight: "700", fontSize: "14px" }}>Kho Quà Thưởng 🎁</h4>
                  
                  <form onSubmit={handleAddReward} className="pool-input-group">
                    <input
                      type="text"
                      className="cute-input"
                      placeholder="Thêm quà..."
                      value={newReward}
                      onChange={(e) => setNewReward(e.target.value)}
                      style={{ padding: "8px 12px", borderRadius: "10px", fontSize: "12px" }}
                    />
                    <button type="submit" className="cute-btn" style={{ padding: "8px 12px", borderRadius: "10px", fontSize: "12px" }}>
                      Thêm
                    </button>
                  </form>

                  <div className="pool-list">
                    {rewardsPool.map((reward) => (
                      <div key={reward.id} className="pool-item">
                        <span>{reward.content}</span>
                        <button className="pool-delete-btn" onClick={() => handleDeleteReward(reward.id)}>
                          🗑️
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Punishments Column */}
                <div className="pool-column">
                  <h4 style={{ fontWeight: "700", fontSize: "14px" }}>Kho Hình Phạt 💀</h4>
                  
                  <form onSubmit={handleAddPunishment} className="pool-input-group">
                    <input
                      type="text"
                      className="cute-input"
                      placeholder="Thêm phạt..."
                      value={newPunishment}
                      onChange={(e) => setNewPunishment(e.target.value)}
                      style={{ padding: "8px 12px", borderRadius: "10px", fontSize: "12px" }}
                    />
                    <button type="submit" className="cute-btn" style={{ padding: "8px 12px", borderRadius: "10px", fontSize: "12px" }}>
                      Thêm
                    </button>
                  </form>

                  <div className="pool-list">
                    {punishmentsPool.map((punish) => (
                      <div key={punish.id} className="pool-item">
                        <span>{punish.content}</span>
                        <button className="pool-delete-btn" onClick={() => handleDeletePunishment(punish.id)}>
                          🗑️
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            )}
          </section>

        </div>

        {/* RIGHT COLUMN: Love Letters & Messages Timeline */}
        <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>
          
          <section className="glass-card msg-container" style={{ flexGrow: 1, display: "flex", flexDirection: "column" }}>
            <h2 style={{ fontSize: "18px", fontWeight: "700", borderBottom: "1px dashed #ffe4e1", paddingBottom: "10px" }}>
              Hộp Thư Tình Yêu 💌
            </h2>

            {/* Write message */}
            <form onSubmit={handleSendMessage} className="msg-form">
              <textarea
                className="cute-input"
                style={{ resize: "none", height: "90px", borderRadius: "15px" }}
                placeholder="Nhập lời nhắn ngọt ngào của anh/chị gửi cho bạn kia..."
                value={messageContent}
                onChange={(e) => setMessageContent(e.target.value)}
              />
              <div className="checkbox-group">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={sendTelegram}
                    onChange={(e) => setSendTelegram(e.target.checked)}
                  />
                  Gửi Telegram Bot 🤖
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={sendEmail}
                    onChange={(e) => setSendEmail(e.target.checked)}
                  />
                  Gửi Email 📧
                </label>
              </div>
              <button type="submit" className="cute-btn">
                Gửi Thư Tình 💌
              </button>
            </form>

            {/* List messages */}
            <div className="msg-list" style={{ flexGrow: 1 }}>
              {messages.length === 0 ? (
                <div style={{ textAlign: "center", color: "#9c7b84", padding: "30px 0" }}>
                  Chưa có lời nhắn nào. Hãy gửi bức thư đầu tiên nhé! 💖
                </div>
              ) : (
                messages.map((msg) => {
                  let msgType = "received";
                  if (msg.sender === user.key) {
                    msgType = "sent";
                  } else if (msg.sender === "system") {
                    msgType = "system";
                  }

                  const formattedTime = new Date(msg.created_at).toLocaleTimeString("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  }) + " - " + new Date(msg.created_at).toLocaleDateString("vi-VN", {
                    day: "2-digit",
                    month: "2-digit",
                  });

                  return (
                    <div key={msg.id} className={`msg-item ${msgType}`}>
                      <div className="msg-content">{msg.content}</div>
                      <div className="msg-meta">
                        <span>{msg.sender === "system" ? "Hệ thống" : msg.sender === user.key ? "Tôi" : "Đối phương"}</span>
                        <span>{formattedTime}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

        </div>

      </div>

      {/* ADD/EDIT MILESTONE MODAL */}
      {isModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title">
                {isEditMode ? "Chỉnh Sửa Ngày Kỷ Niệm 📝" : "Thêm Ngày Kỷ Niệm Mới 🎉"}
              </h2>
              <button className="close-btn" onClick={resetMilestoneForm}>
                &times;
              </button>
            </div>
            <form onSubmit={handleSubmitMilestone}>
              <div className="form-group">
                <label>Tên Ngày Kỷ Niệm 🌹</label>
                <input
                  type="text"
                  className="cute-input"
                  placeholder="Ví dụ: Ngày đầu tiên tỏ tình"
                  value={milestoneTitle}
                  required
                  disabled={isEditMode && milestoneTitle === "Ngày chúng mình chính thức bên nhau"}
                  onChange={(e) => setMilestoneTitle(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Thời Gian 📅</label>
                <input
                  type="date"
                  className="cute-input"
                  value={milestoneDate}
                  required
                  onChange={(e) => setMilestoneDate(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Biểu Tượng Cảm Xúc (Icon) 💖</label>
                <select
                  className="cute-input"
                  value={milestoneIcon}
                  onChange={(e) => setMilestoneIcon(e.target.value)}
                >
                  <option value="💖">💖 Trái tim</option>
                  <option value="🌹">🌹 Hoa hồng</option>
                  <option value="🍕">🍕 Ăn uống</option>
                  <option value="✈️">✈️ Du lịch</option>
                  <option value="🎂">🎂 Sinh nhật</option>
                  <option value="🎁">🎁 Quà tặng</option>
                  <option value="🏡">🏡 Nhà mới</option>
                  <option value="💍">💍 Nhẫn cưới</option>
                </select>
              </div>
              <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
                <button type="submit" className="cute-btn" style={{ flexGrow: 1 }}>
                  {isEditMode ? "Cập Nhật 💾" : "Lưu Lại 💾"}
                </button>
                <button
                  type="button"
                  className="cute-btn secondary"
                  onClick={resetMilestoneForm}
                >
                  Hủy ❌
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
