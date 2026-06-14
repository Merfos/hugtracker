import { useState, useEffect, useRef } from 'react';
import './TrainTracker.css';

// Get today's date in Warsaw (Poland) to ensure we always use the correct day
// regardless of the viewer's local timezone (e.g. if viewer is in USA and it's yesterday)
const warsawDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date());

// Departure from Lviv: 15:00 Kyiv time (UTC+3)
const MOCK_DEPARTURE = new Date(`${warsawDateStr}T15:00:00+03:00`);

// Arrival to Krakow (обійми 🫂): 20:00 Warsaw time (UTC+2)
const MOCK_ARRIVAL = new Date(`${warsawDateStr}T20:00:00+02:00`);

export default function TrainTracker() {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [delayMinutes, setDelayMinutes] = useState(0);
  const [useLocalState, setUseLocalState] = useState(false);
  const [popups, setPopups] = useState([]);
  const [scrollOffset, setScrollOffset] = useState(0);
  const touchStartY = useRef(0);
  const countdownRef = useRef(null);

  const [departureTime, setDepartureTime] = useState(MOCK_DEPARTURE);
  const [arrivalTime, setArrivalTime] = useState(MOCK_ARRIVAL);

  useEffect(() => {
    const now = new Date();
    if (now > MOCK_ARRIVAL || now < MOCK_DEPARTURE) {
      const dep = new Date(now.getTime() - 2 * 60 * 60 * 1000);
      const arr = new Date(now.getTime() + 4 * 60 * 60 * 1000);
      setDepartureTime(dep);
      setArrivalTime(arr);
    }
  }, []);

  // Fetch delay from backend
  const fetchDelay = async () => {
    if (useLocalState) return;
    try {
      const res = await fetch('/api/delay');
      if (res.ok) {
        const data = await res.json();
        if (typeof data.delayMinutes === 'number') {
          setDelayMinutes(data.delayMinutes);
        }
      } else if (res.status === 404 || res.status === 500) {
        // Fallback for local Vite dev environment without Vercel CLI, or missing KV env vars
        setUseLocalState(true);
      }
    } catch (e) {
      setUseLocalState(true);
    }
  };

  // Poll for updates every 5 seconds
  useEffect(() => {
    fetchDelay();
    const pollInterval = setInterval(fetchDelay, 5000);
    return () => clearInterval(pollInterval);
  }, [useLocalState]);

  // Simulate passage of time
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const totalDurationMs = arrivalTime.getTime() - departureTime.getTime() + delayMinutes * 60000;
  const elapsedMs = currentTime.getTime() - departureTime.getTime();
  
  let progress = (elapsedMs / totalDurationMs) * 100;
  if (progress < 0) progress = 0;
  if (progress > 100) progress = 100;

  const actualArrival = new Date(arrivalTime.getTime() + delayMinutes * 60000);
  const timeRemainingMs = actualArrival.getTime() - currentTime.getTime();

  const handleTimeChange = async (amount, event) => {
    // Optimistic local update
    setDelayMinutes(prev => prev + amount);
    
    let startX = event.clientX;
    let startY = event.clientY;

    if (countdownRef.current) {
      const rect = countdownRef.current.getBoundingClientRect();
      startX = rect.left + rect.width / 2;
      startY = rect.top + rect.height / 2;
    }

    // Add visual popup
    const newPopup = {
      id: Date.now(),
      amount,
      x: startX,
      y: startY
    };
    setPopups(prev => [...prev, newPopup]);

    // Send to backend if configured
    if (!useLocalState) {
      try {
        await fetch('/api/delay', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount })
        });
      } catch (e) {
        console.error('Failed to update global delay:', e);
      }
    }
    
    // Remove after animation completes
    setTimeout(() => {
      setPopups(prev => prev.filter(p => p.id !== newPopup.id));
    }, 1000);
  };

  const isArrived = timeRemainingMs <= 0;
  const remainingDate = new Date(Math.max(0, timeRemainingMs));
  const hours = remainingDate.getUTCHours().toString().padStart(2, '0');
  const minutes = remainingDate.getUTCMinutes().toString().padStart(2, '0');
  const seconds = remainingDate.getUTCSeconds().toString().padStart(2, '0');

  const handleWheel = (e) => {
    const scrollSensitivity = 0.05;
    setScrollOffset(prev => {
      let newOffset = prev - e.deltaY * scrollSensitivity;
      // Allow scrolling 10% past Lviv, but stop exactly at Krakow (100%)
      if (progress + newOffset < -10) newOffset = -10 - progress;
      if (progress + newOffset > 100) newOffset = 100 - progress;
      return newOffset;
    });
  };

  const handleTouchStart = (e) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e) => {
    const currentY = e.touches[0].clientY;
    const deltaY = touchStartY.current - currentY;
    touchStartY.current = currentY;
    
    const scrollSensitivity = 0.1;
    setScrollOffset(prev => {
      let newOffset = prev - deltaY * scrollSensitivity;
      if (progress + newOffset < -10) newOffset = -10 - progress;
      if (progress + newOffset > 100) newOffset = 100 - progress;
      return newOffset;
    });
  };

  return (
    <div 
      className="tracker-container"
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
    >
      <div className="perspective-viewport">
        {/* 3D World container */}
        <div className="world-3d">
          {/* The road surface moves downward as progress increases */}
          <div 
            className="track-surface" 
            style={{ transform: `translateY(${progress + scrollOffset}%)` }}
          >
            {/* Start marker (Lviv) */}
            <div className="marker" style={{ bottom: '0%' }}>
              <div className="content-unskew">
                <div className="emoji">🏠</div>
                <div className="label">Lviv</div>
              </div>
            </div>

            {/* Middle marker (Przemysl) */}
            <div className="marker" style={{ bottom: '40%' }}>
              <div className="content-unskew">
                <div className="emoji">🇵🇱</div>
                <div className="label">Przemysl</div>
              </div>
            </div>

            {/* End marker (Krakow) */}
            <div className="marker" style={{ bottom: '100%' }}>
              <div className="content-unskew">
                <div className="emoji">🫂</div>
                <div className="label">Krakow</div>
              </div>
            </div>

            {/* The Train physically placed on the track */}
            <div className="train-model" style={{ bottom: `${progress}%` }}>
              <div className="content-unskew">
                <div className="emoji train-wobble">🚂</div>
              </div>
            </div>
          </div>
        </div>

        {/* Floating countdown overlay */}
        <div className="countdown-overlay">
          {Math.abs(scrollOffset) > 0.5 && (
            <button 
              className="back-to-train-btn"
              onClick={() => setScrollOffset(0)}
            >
              🚀 Повернутись до потяга
            </button>
          )}
          <div className="countdown-wrapper">
            <button className="time-btn" onClick={(e) => handleTimeChange(-10, e)}>-</button>
            <div className="countdown" ref={countdownRef}>
              {isArrived ? "ARRIVED" : `${hours}:${minutes}:${seconds}`}
            </div>
            <button className="time-btn" onClick={(e) => handleTimeChange(10, e)}>+</button>
          </div>
          <div className="progress-text">
            {progress.toFixed(1)}% Completed
          </div>
        </div>
      </div>

      {popups.map(popup => (
        <div 
          key={popup.id} 
          className={`floating-popup ${popup.amount > 0 ? 'popup-red' : 'popup-green'}`}
          style={{ left: popup.x, top: popup.y }}
        >
          {popup.amount > 0 ? `+${popup.amount}` : popup.amount}
        </div>
      ))}
    </div>
  );
}
