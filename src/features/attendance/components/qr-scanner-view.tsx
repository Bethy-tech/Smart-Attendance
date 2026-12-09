"use client";

import { BrowserQRCodeReader, type IScannerControls } from "@zxing/browser";
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  MapPin,
  QrCode,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { SPRING_TACTILE } from "@/components/motion/motion-tokens";
import { PageTransition } from "@/components/motion/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SessionPromptMeta {
  id: string;
  title: string;
  requirePin: boolean;
  requireGeofence: boolean;
}

export function QrScannerView() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [qrPayload, setQrPayload] = useState("");
  const [sessionMeta, setSessionMeta] = useState<SessionPromptMeta | null>(null);
  const [pinCode, setPinCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    sessionTitle: string;
    anomaliesDetected: number;
  } | null>(null);

  const stopCamera = useCallback(() => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setCameraActive(false);
  }, []);

  const submitCheckIn = useCallback(
    async (payloadToSubmit: string, pinToSubmit: string, meta?: SessionPromptMeta | null) => {
      setSubmitting(true);
      setErrorMsg(null);

      let lat: number | null = null;
      let lng: number | null = null;

      if (meta?.requireGeofence && typeof navigator !== "undefined" && "geolocation" in navigator) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 5000,
            });
          });
          lat = pos.coords.latitude;
          lng = pos.coords.longitude;
        } catch {
          // Optional location failure does not hard-block submission; server handles transparent review flagging
        }
      }

      try {
        const res = await fetch("/api/attendance/check-in", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            qrPayload: payloadToSubmit,
            pinCode: pinToSubmit || null,
            lat,
            lng,
          }),
        });
        const json = (await res.json()) as {
          ok: boolean;
          message?: string;
          anomaliesDetected?: number;
          data?: { session_title?: string };
        };
        if (!res.ok || !json.ok) {
          setErrorMsg(json.message ?? "Check-in could not be recorded.");
          return;
        }

        stopCamera();
        setSuccessInfo({
          sessionTitle: json.data?.session_title ?? meta?.title ?? "Attendance Session",
          anomaliesDetected: json.anomaliesDetected ?? 0,
        });
      } catch {
        setErrorMsg("Network error submitting attendance check-in.");
      } finally {
        setSubmitting(false);
      }
    },
    [stopCamera],
  );

  const handleDetectedPayload = useCallback(
    async (rawPayload: string) => {
      const trimmed = rawPayload.trim();
      setQrPayload(trimmed);
      setErrorMsg(null);

      const parts = trimmed.split(".");
      const sessionId = parts[0] === "sa1" && parts[1] ? parts[1] : null;
      if (!sessionId) {
        setErrorMsg("Scanned code is not a valid Smart Attendance QR token.");
        return;
      }

      stopCamera();

      try {
        const res = await fetch(`/api/sessions/${sessionId}/meta`);
        const json = (await res.json()) as {
          ok: boolean;
          data?: SessionPromptMeta;
          message?: string;
        };

        if (!res.ok || !json.ok || !json.data) {
          setErrorMsg(json.message ?? "Session is inaccessible or no longer active.");
          return;
        }

        setSessionMeta(json.data);
        if (!json.data.requirePin) {
          await submitCheckIn(trimmed, "", json.data);
        }
      } catch {
        setErrorMsg("Unable to verify session metadata.");
      }
    },
    [stopCamera, submitCheckIn],
  );

  const startCamera = useCallback(async () => {
    if (!videoRef.current) return;
    setCameraError(null);
    setErrorMsg(null);
    setSuccessInfo(null);

    try {
      const reader = new BrowserQRCodeReader();
      setCameraActive(true);
      const controls = await reader.decodeFromConstraints(
        { video: { facingMode: { ideal: "environment" } } },
        videoRef.current,
        (result) => {
          if (result) {
            void handleDetectedPayload(result.getText());
          }
        },
      );
      controlsRef.current = controls;
    } catch {
      setCameraActive(false);
      setCameraError(
        "Camera access was blocked or unavailable on this device. You can paste a QR payload below instead.",
      );
    }
  }, [handleDetectedPayload]);

  useEffect(() => {
    return () => {
      controlsRef.current?.stop();
    };
  }, []);

  return (
    <PageTransition className="mx-auto max-w-xl space-y-5">
      <div className="border-b border-border pb-4">
        <Badge variant="default">Mobile &amp; Web QR Check-In</Badge>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Scan Attendance QR</h1>
        <p className="mt-1 text-sm text-secondary-foreground">
          Point your camera at the active QR code displayed by your lecturer or event organizer.
        </p>
      </div>

      <AnimatePresence mode="wait">
        {successInfo ? (
          <motion.div
            key="success"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={SPRING_TACTILE}
          >
            <Card className="border-present-border bg-present-soft/50">
              <CardContent className="flex flex-col items-center space-y-3 py-8 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-present-soft text-present">
                  <CheckCircle2 className="size-7" />
                </div>
                <h2 className="text-lg font-semibold text-foreground">Attendance Recorded</h2>
                <p className="text-xs text-secondary-foreground">
                  Verified for <strong>{successInfo.sessionTitle}</strong>
                </p>
                {successInfo.anomaliesDetected > 0 ? (
                  <p className="text-[11px] text-warning">
                    Note: A location or timing review flag was attached for instructor visibility.
                  </p>
                ) : null}
                <div className="flex gap-2 pt-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href="/student">View My Attendance</Link>
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setSuccessInfo(null);
                      setSessionMeta(null);
                      setQrPayload("");
                      setPinCode("");
                    }}
                  >
                    Scan Another
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ) : (
          <Card key="scanner">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Camera Viewfinder</CardTitle>
                <Button
                  variant={cameraActive ? "outline" : "default"}
                  size="sm"
                  onClick={() => (cameraActive ? stopCamera() : void startCamera())}
                >
                  {cameraActive ? (
                    <>
                      <CameraOff className="size-3.5" />
                      Stop Camera
                    </>
                  ) : (
                    <>
                      <Camera className="size-3.5" />
                      Enable Camera
                    </>
                  )}
                </Button>
              </div>
              <CardDescription>
                Requires camera permission only while scanning. No device fingerprint is collected.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {cameraError ? (
                <div className="flex items-start gap-2 rounded-md border border-warning-border bg-warning-soft p-3 text-xs text-warning">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{cameraError}</span>
                </div>
              ) : null}

              {errorMsg ? (
                <div className="flex items-start gap-2 rounded-md border border-absent-border bg-absent-soft p-3 text-xs text-absent">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              ) : null}

              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-border bg-slate-950">
                <video
                  ref={videoRef}
                  className="h-full w-full object-cover"
                  playsInline
                  muted
                />
                {!cameraActive ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                    <QrCode className="size-10 opacity-70" />
                    <span>Tap &ldquo;Enable Camera&rdquo; to scan the session QR code</span>
                  </div>
                ) : (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="h-44 w-44 rounded-lg border-2 border-primary/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                  </div>
                )}
              </div>

              {sessionMeta?.requirePin ? (
                <div className="space-y-2.5 rounded-md border border-primary-soft-border bg-primary-soft/60 p-3.5">
                  <p className="text-xs font-semibold text-foreground">
                    Classroom PIN Required for &ldquo;{sessionMeta.title}&rdquo;
                  </p>
                  {sessionMeta.requireGeofence ? (
                    <p className="flex items-center gap-1.5 text-[11px] text-secondary-foreground">
                      <MapPin className="size-3.5 text-primary" />
                      Optional room proximity check is enabled on this session.
                    </p>
                  ) : null}
                  <div className="flex gap-2">
                    <Input
                      placeholder="4-digit PIN"
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value)}
                      maxLength={8}
                      className="font-mono tracking-widest"
                    />
                    <Button
                      disabled={submitting || pinCode.trim().length < 2}
                      onClick={() => void submitCheckIn(qrPayload, pinCode, sessionMeta)}
                    >
                      {submitting ? <Loader2 className="size-4 animate-spin" /> : "Verify"}
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Fallback manual payload entry */}
              <div className="space-y-2 border-t border-border pt-3">
                <Label htmlFor="manual-qr">Manual Code Fallback</Label>
                <div className="flex gap-2">
                  <Input
                    id="manual-qr"
                    placeholder="sa1.<session-uuid>.<token>"
                    value={qrPayload}
                    onChange={(e) => setQrPayload(e.target.value)}
                    className="font-mono text-xs"
                  />
                  <Button
                    variant="secondary"
                    disabled={submitting || qrPayload.trim().length < 20}
                    onClick={() => void handleDetectedPayload(qrPayload)}
                  >
                    {submitting ? <Loader2 className="size-4 animate-spin" /> : "Submit"}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </AnimatePresence>
    </PageTransition>
  );
}
