// Audio announcement engine for Government Queue Display & Workstations
class QueueAudioAnnouncer {
  constructor() {
    this.audioCtx = null;
    this.soundEnabled = true;
    this.speechSynthesis = window.speechSynthesis || null;
    this.announcementQueue = [];
    this.isAnnouncing = false;
  }

  initAudio() {
    if (!this.audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.audioCtx = new AudioContext();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    this.soundEnabled = true;
    return this.soundEnabled;
  }

  toggleSound(forceState = null) {
    if (forceState !== null) {
      this.soundEnabled = forceState;
    } else {
      this.soundEnabled = !this.soundEnabled;
    }

    if (this.soundEnabled) {
      this.initAudio();
      this.playChime();
    }
    return this.soundEnabled;
  }

  // Dual chime chime (government announcement bell)
  playChime() {
    if (!this.soundEnabled) return;
    try {
      this.initAudio();
      if (!this.audioCtx) return;

      const now = this.audioCtx.currentTime;
      
      // Tone 1: E5 (659 Hz)
      const osc1 = this.audioCtx.createOscillator();
      const gain1 = this.audioCtx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(659.25, now);
      gain1.gain.setValueAtTime(0.25, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc1.connect(gain1);
      gain1.connect(this.audioCtx.destination);
      osc1.start(now);
      osc1.stop(now + 0.55);

      // Tone 2: C5 (523 Hz) after a short gap
      const osc2 = this.audioCtx.createOscillator();
      const gain2 = this.audioCtx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(523.25, now + 0.35);
      gain2.gain.setValueAtTime(0.3, now + 0.35);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      osc2.connect(gain2);
      gain2.connect(this.audioCtx.destination);
      osc2.start(now + 0.35);
      osc2.stop(now + 1.1);
    } catch (e) {
      console.warn('Web Audio chime playback failed:', e);
    }
  }

  // Format token string for clear speech e.g., "REV-102" -> "R E V, 1 0 2"
  formatTokenForSpeech(tokenNumber) {
    if (!tokenNumber) return '';
    const parts = tokenNumber.split('-');
    if (parts.length === 2) {
      const letters = parts[0].split('').join(' ');
      const numbers = parts[1].split('').join(' ');
      return `${letters}, ${numbers}`;
    }
    return tokenNumber.split('').join(' ');
  }

  // Enqueue announcement to prevent audio overlap
  announceCall(tokenNumber, counterName) {
    if (!this.soundEnabled) return;

    this.announcementQueue.push({ tokenNumber, counterName });
    if (!this.isAnnouncing) {
      this.processQueue();
    }
  }

  processQueue() {
    if (this.announcementQueue.length === 0) {
      this.isAnnouncing = false;
      return;
    }

    this.isAnnouncing = true;
    const item = this.announcementQueue.shift();

    // 1. Play ding-dong chime
    this.playChime();

    // 2. Wait 600ms then speak
    setTimeout(() => {
      if (!this.speechSynthesis) {
        this.isAnnouncing = false;
        this.processQueue();
        return;
      }

      const spokenToken = this.formatTokenForSpeech(item.tokenNumber);
      // Clean counter name for speech, e.g. "Counter 01" -> "Counter 1"
      const spokenCounter = item.counterName.replace(/\b0+(\d)/, '$1');
      const text = `Token number ${spokenToken}, please proceed to ${spokenCounter}.`;

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.9; // Slightly slower for clarity in public hall
      utterance.pitch = 1.0;
      utterance.lang = 'en-US';

      // Pick clear English voice if available
      const voices = this.speechSynthesis.getVoices();
      const preferredVoice = voices.find(v => v.lang.startsWith('en') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Microsoft') || v.name.includes('Samantha')));
      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }

      utterance.onend = () => {
        setTimeout(() => {
          this.processQueue();
        }, 500);
      };

      utterance.onerror = () => {
        this.processQueue();
      };

      this.speechSynthesis.speak(utterance);
    }, 600);
  }
}

// Global instance
window.queueAnnouncer = new QueueAudioAnnouncer();
