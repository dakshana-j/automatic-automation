/**
 * Recording Helper - Manages screen recordings for test execution
 * 
 * Uses Appium's startRecordingScreen/stopRecordingScreen to capture video.
 * Recording runs for the entire test (pass or fail).
 * 
 * Requirements:
 * - Simulator: No extra dependencies (uses native simctl)
 * - Real Device: Requires ffmpeg (`brew install ffmpeg`)
 * 
 * Usage:
 *   await startRecording(driver);
 *   // ... run test ...
 *   const recordingPath = await stopAndSaveRecording(driver, 'sanity-full-flow');
 */

import { Browser } from 'webdriverio';
import * as fs from 'fs';
import * as path from 'path';

// Results directory
const RESULTS_DIR = path.resolve(process.cwd(), 'test-results');
const RECORDINGS_DIR = path.join(RESULTS_DIR, 'recordings');

// Recording state
let isRecording = false;
let recordingStartTime: Date | null = null;

/**
 * Ensure recordings directory exists
 */
function ensureRecordingsDir(): void {
  if (!fs.existsSync(RECORDINGS_DIR)) {
    fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
  }
}

/**
 * Generate timestamp string for filenames
 */
function getTimestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

/**
 * Start screen recording
 * 
 * @param driver - WebDriverIO browser instance
 * @param options - Recording options
 */
export async function startRecording(
  driver: Browser,
  options: {
    timeLimit?: number;  // Max recording duration in seconds (default: 600 = 10 min)
    videoQuality?: 'low' | 'medium' | 'high';  // Video quality (default: medium)
    forceRestart?: boolean;  // Force restart if already recording
  } = {}
): Promise<boolean> {
  const { timeLimit = 600, videoQuality = 'medium', forceRestart = false } = options;
  
  if (isRecording && !forceRestart) {
    console.log('⚠️ Recording already in progress');
    return true;
  }
  
  try {
    // Stop any existing recording first
    if (isRecording) {
      await stopRecording(driver);
    }
    
    // Start new recording
    await driver.startRecordingScreen({
      timeLimit,
      videoQuality,
      forceRestart: true,
    });
    
    isRecording = true;
    recordingStartTime = new Date();
    console.log(`🎬 Screen recording started (max ${timeLimit}s, quality: ${videoQuality})`);
    
    return true;
  } catch (error) {
    const errorMessage = (error as Error).message;
    
    // Handle ffmpeg not installed error gracefully
    if (errorMessage.includes('ffmpeg')) {
      console.warn('⚠️ Screen recording unavailable: ffmpeg not installed');
      console.warn('   Install with: brew install ffmpeg');
      return false;
    }
    
    console.error(`❌ Failed to start recording: ${errorMessage}`);
    return false;
  }
}

/**
 * Stop recording without saving (internal use)
 */
async function stopRecording(driver: Browser): Promise<string | null> {
  if (!isRecording) {
    return null;
  }
  
  try {
    const base64 = await driver.stopRecordingScreen();
    isRecording = false;
    recordingStartTime = null;
    return base64;
  } catch (error) {
    console.error(`❌ Failed to stop recording: ${(error as Error).message}`);
    isRecording = false;
    recordingStartTime = null;
    return null;
  }
}

/**
 * Stop recording and save to disk
 * 
 * @param driver - WebDriverIO browser instance
 * @param name - Base name for the recording file
 * @returns Full path to saved recording, or null if failed
 */
export async function stopAndSaveRecording(
  driver: Browser,
  name: string
): Promise<string | null> {
  if (!isRecording) {
    console.log('ℹ️ No recording in progress to stop');
    return null;
  }
  
  try {
    ensureRecordingsDir();
    
    const timestamp = getTimestamp();
    const filename = `${name}-${timestamp}.mp4`;
    const filepath = path.join(RECORDINGS_DIR, filename);
    
    // Stop and get base64 video data
    const base64 = await stopRecording(driver);
    
    if (!base64) {
      console.error('❌ No recording data received');
      return null;
    }
    
    // Save to disk
    const buffer = Buffer.from(base64, 'base64');
    fs.writeFileSync(filepath, buffer);
    
    const fileSizeMB = (buffer.length / (1024 * 1024)).toFixed(2);
    console.log(`🎬 Recording saved: ${filepath} (${fileSizeMB} MB)`);
    
    return filepath;
  } catch (error) {
    console.error(`❌ Failed to save recording: ${(error as Error).message}`);
    isRecording = false;
    recordingStartTime = null;
    return null;
  }
}

/**
 * Check if recording is currently active
 */
export function isRecordingActive(): boolean {
  return isRecording;
}

/**
 * Get recording duration in seconds (if recording is active)
 */
export function getRecordingDuration(): number | null {
  if (!isRecording || !recordingStartTime) {
    return null;
  }
  return Math.floor((Date.now() - recordingStartTime.getTime()) / 1000);
}

/**
 * Clean up old recordings (utility for maintenance)
 * 
 * @param maxAgeDays - Delete recordings older than this many days
 */
export function cleanOldRecordings(maxAgeDays: number = 7): void {
  try {
    if (!fs.existsSync(RECORDINGS_DIR)) {
      return;
    }
    
    const now = Date.now();
    const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;
    
    const files = fs.readdirSync(RECORDINGS_DIR);
    for (const file of files) {
      const filepath = path.join(RECORDINGS_DIR, file);
      const stats = fs.statSync(filepath);
      
      if (now - stats.mtimeMs > maxAgeMs) {
        fs.unlinkSync(filepath);
        console.log(`🗑️ Deleted old recording: ${file}`);
      }
    }
  } catch (error) {
    console.error(`⚠️ Failed to clean old recordings: ${(error as Error).message}`);
  }
}

/**
 * Get recordings directory path
 */
export function getRecordingsDir(): string {
  return RECORDINGS_DIR;
}

export default {
  startRecording,
  stopAndSaveRecording,
  isRecordingActive,
  getRecordingDuration,
  cleanOldRecordings,
  getRecordingsDir,
};
