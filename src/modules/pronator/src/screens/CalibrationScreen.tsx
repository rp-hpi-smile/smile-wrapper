/**
 * CalibrationScreen — real baseline capture.
 *
 * Runs live calibration frames through the shared AssessmentSession's
 * DriftAnalyzer to compute a real Baseline of the user's starting arm position,
 * then dispatches CALIBRATION_COMPLETE with that baseline. Self-advancing so the
 * workflow never dead-ends: if strict calibration fails, a usable fallback
 * baseline is still produced.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppEvent, CVFrameResult } from '../types/index';
import { getConfigStore } from '../config/ConfigStore';
import { useAssessmentSession } from '../session/AssessmentSessionContext';
import { CameraOverlay } from '../components/CameraOverlay';
import { PdHeader } from '../components/PdHeader';
import '../components/PdLive.css';

/** Overlay text while the baseline is captured. */
export const CALIBRATING_TEXT = 'Calibrating - hold still';

interface CalibrationScreenProps {
  dispatch: React.Dispatch<AppEvent>;
}

export function CalibrationScreen({ dispatch }: CalibrationScreenProps) {
  const session = useAssessmentSession();
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('Hold your arm steady — capturing your starting position…');
  const doneRef = useRef(false);

  // ─── Live camera stage (display only) ───────────────────────────────────
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [displaySize, setDisplaySize] = useState({ width: 640, height: 360 });
  const [videoDimensions, setVideoDimensions] = useState({ width: 1280, height: 720 });
  const [poseLandmarks, setPoseLandmarks] = useState<CVFrameResult['poseLandmarks']>(null);
  const [handLandmarks, setHandLandmarks] = useState<CVFrameResult['handLandmarks']>(null);

  // Show the session's stream and draw the skeleton from the frames the
  // calibration already processes (no second CV pass).
  useEffect(() => {
    const stream = session.getStream();
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
    return session.observeFrames((frame) => {
      setPoseLandmarks(frame.poseLandmarks ?? null);
      setHandLandmarks(frame.handLandmarks ?? null);
    });
  }, [session]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setDisplaySize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleVideoLoaded = useCallback(() => {
    const video = videoRef.current;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      setVideoDimensions({ width: video.videoWidth, height: video.videoHeight });
    }
  }, []);

  useEffect(() => {
    doneRef.current = false;
    const config = getConfigStore();
    const durationMs = Math.round(config.get('calibrationDuration') * 1000);

    void (async () => {
      try {
        const { success, baseline } = await session.calibrate(durationMs, (pct) => {
          setProgress(pct);
        });
        if (doneRef.current) return;
        doneRef.current = true;
        setProgress(100);
        setStatus(
          success
            ? 'Baseline captured.'
            : 'Baseline captured (best effort — hold steadier next time for a cleaner reading).'
        );
        dispatch({ type: 'CALIBRATION_COMPLETE', baseline });
      } catch {
        // Even on unexpected failure, advance with whatever baseline exists so
        // the user is never stuck. The session provides a fallback baseline.
        if (doneRef.current) return;
        doneRef.current = true;
        const baseline =
          session.getBaseline() ?? {
            leftArm: {
              shoulderPos: { x: 0, y: 0, z: 0 },
              elbowPos: { x: 0, y: 0, z: 0 },
              wristPos: { x: 0, y: 0, z: 0 },
              normalizedWristHeight: 0,
              elbowExtensionAngle: 180,
              palmOrientationAngle: 0,
              armLength: 0.2,
            },
            rightArm: {
              shoulderPos: { x: 0, y: 0, z: 0 },
              elbowPos: { x: 0, y: 0, z: 0 },
              wristPos: { x: 0, y: 0, z: 0 },
              normalizedWristHeight: 0,
              elbowExtensionAngle: 180,
              palmOrientationAngle: 0,
              armLength: 0.2,
            },
            torsoAngle: 0,
            shoulderWidth: 0.2,
            captureFrameCount: 0,
            captureStartTime: Date.now(),
            captureEndTime: Date.now(),
          };
        dispatch({ type: 'CALIBRATION_COMPLETE', baseline });
      }
    })();

    return () => {
      doneRef.current = true;
    };
  }, [dispatch, session]);

  return (
    <div className="calibration-screen pd-live" role="region" aria-label="Calibration">
      <PdHeader step={2} />
      <div className="smile-camera-stage pd-live__stage" ref={stageRef}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          onLoadedMetadata={handleVideoLoaded}
          aria-label="Live camera preview during calibration"
        />
        <CameraOverlay
          width={displaySize.width}
          height={displaySize.height}
          videoWidth={videoDimensions.width}
          videoHeight={videoDimensions.height}
          objectFit="cover"
          mirrored
          mode="tracking"
          poseLandmarks={poseLandmarks}
          handLandmarks={handLandmarks}
        />
        <div className="pd-live__center" role="status" aria-live="polite">
          <p className="pd-live__center-title">{CALIBRATING_TEXT}</p>
          <div
            className="pd-live__progress"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Calibration progress"
          >
            <div style={{ width: `${progress}%` }} />
          </div>
          <p className="pd-live__center-sub">
            {progress}% · {status}
          </p>
        </div>
      </div>
    </div>
  );
}
