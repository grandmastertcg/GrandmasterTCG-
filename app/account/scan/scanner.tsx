"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { SALE_CONDITIONS, SALE_GAMES, languagesFor } from "@/lib/catalog";
import { RaritySelect } from "@/components/rarity-control";
import { CAMERA_CONSTRAINTS, CAMERA_FALLBACK, LISTING_DRAFT_KEY, OCR_TEXT_FLOOR, SCAN_BATCH_CAP, authorisedScanImage, cameraFailure, collectionPayload, duplicateOf, finishOptions, knownFinish, listingDraft, penceFromPounds, rankMatches, readCardText, scanKey, type ConfirmedScan, type ScanMatch } from "@/lib/card-scan";
import { SCAN_MAX_EDGE, cardCrop, scanImageError } from "@/lib/scan-image";
import { EXTERNAL_MARKET_PRICES_ENABLED, MARKET_PRICE_SOURCES } from "@/lib/scan-prices";
import { cancelCardRecognition, recogniseCard } from "@/lib/scan-provider";

type QueueItem = ConfirmedScan & { id: string; status: string; duplicate: boolean; allowDuplicate: boolean };
type CropBox = { left: number; top: number; width: number; height: number };
type CameraState = "off" | "starting" | "live" | "denied" | "missing" | "failed";
type ReadState = "idle" | "reading" | "success" | "failed";
type DragMode = "move" | "nw" | "ne" | "sw" | "se";

const CONDITION_HELP: Record<string, string> = {
  "Near Mint (NM)": "Looks unmarked and unplayed.",
  "Lightly Played (LP)": "A few small marks from careful play.",
  "Moderately Played (MP)": "Clear wear, and still fully readable.",
  "Heavily Played (HP)": "Heavy wear, creases or scuffing.",
  "Damaged (DMG)": "A tear, crease or other serious damage."
};

const emptyCard = (): ConfirmedScan => ({
  catalogueId: null,
  game: "Pokémon",
  name: "",
  setName: "",
  cardNumber: "",
  language: "English",
  edition: "",
  finish: "",
  rarity: "",
  quantity: 1,
  condition: "",
  purchasePence: null,
  notes: "",
  confirmed: false
});

export default function Scanner({ token }: { token: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const viewRef = useRef<HTMLCanvasElement>(null);
  const readRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sourceRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ mode: DragMode; x: number; y: number; crop: CropBox } | null>(null);
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState("");
  const [camera, setCamera] = useState<CameraState>("off");
  const [readState, setReadState] = useState<ReadState>("idle");
  const [hasImage, setHasImage] = useState(false);
  const [card, setCard] = useState<ConfirmedScan>(emptyCard);
  const [matches, setMatches] = useState<ScanMatch[]>([]);
  const [matchNote, setMatchNote] = useState("");
  const [selected, setSelected] = useState("");
  const [turns, setTurns] = useState(0);
  const [crop, setCrop] = useState<CropBox>({ left: 11, top: 5, width: 78, height: 90 });
  const [confidence, setConfidence] = useState<number | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [searching, setSearching] = useState(false);
  const [saved, setSaved] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [priceText, setPriceText] = useState("");
  const saveLock = useRef(false);
  const lastSaved = useRef("");
  const reading = readState === "reading";

  useEffect(() => {
    const stop = () => stopCamera();
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      stopCamera();
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (camera !== "live" || !video || !stream) return;
    video.srcObject = stream;
    void video.play().catch(() => {
      setMessage("The camera picture is not ready yet.");
    });
  }, [camera]);

  useEffect(() => {
    paint(viewRef.current, readRef.current, sourceRef.current, turns, crop);
  });

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  function closeCamera() {
    stopCamera();
    setCamera("off");
  }

  async function startCamera() {
    setMessage("");
    setCamera("starting");
    stopCamera();
    try {
      const stream = await openCamera();
      streamRef.current = stream;
      setCamera("live");
    } catch (error) {
      stopCamera();
      const name = error instanceof DOMException ? error.name : "";
      setCamera(cameraStateFor(name));
      setMessage(cameraFailure(name));
    }
  }

  function captureFrame() {
    const video = videoRef.current;
    if (!video || video.videoWidth < 2) {
      setMessage("The camera picture is not ready yet.");
      return;
    }
    const fitted = fit(video.videoWidth, video.videoHeight);
    const canvas = document.createElement("canvas");
    canvas.width = fitted.width;
    canvas.height = fitted.height;
    canvas.getContext("2d")?.drawImage(video, 0, 0, fitted.width, fitted.height);
    sourceRef.current = canvas;
    setTurns(0);
    setCrop(cardCrop(canvas.width, canvas.height));
    setHasImage(true);
    setReadState("idle");
    setConfidence(null);
    closeCamera();
  }

  async function useFile(file: File | null) {
    setMessage("");
    if (!file) return;
    const problem = scanImageError(file.size);
    if (problem) {
      setReadState("failed");
      setMessage(problem);
      return;
    }
    const decoded = await createImageBitmap(file).catch(() => null);
    if (!decoded) {
      setReadState("failed");
      setMessage("That photograph could not be read. Use a JPEG, PNG or WebP.");
      return;
    }
    const fitted = fit(decoded.width, decoded.height);
    const canvas = document.createElement("canvas");
    canvas.width = fitted.width;
    canvas.height = fitted.height;
    canvas.getContext("2d")?.drawImage(decoded, 0, 0, fitted.width, fitted.height);
    decoded.close();
    sourceRef.current = canvas;
    setTurns(0);
    setCrop(cardCrop(canvas.width, canvas.height));
    setHasImage(true);
    setReadState("idle");
    setConfidence(null);
    closeCamera();
  }

  function rotate(direction: 1 | -1) {
    setTurns((value) => {
      const next = (value + direction + 4) % 4;
      const source = sourceRef.current;
      if (source) {
        const width = next % 2 === 0 ? source.width : source.height;
        const height = next % 2 === 0 ? source.height : source.width;
        setCrop(cardCrop(width, height));
      }
      return next;
    });
  }

  function resetCrop() {
    const source = sourceRef.current;
    if (!source) return;
    const width = turns % 2 === 0 ? source.width : source.height;
    const height = turns % 2 === 0 ? source.height : source.width;
    setCrop(cardCrop(width, height));
  }

  function rescan() {
    sourceRef.current = null;
    setHasImage(false);
    setTurns(0);
    setReadState("idle");
    setConfidence(null);
    setWarnings([]);
    setMessage("The photograph was cleared. You can capture it again.");
    paint(viewRef.current, readRef.current, null, 0, crop);
  }

  function beginDrag(event: PointerEvent<HTMLElement>, mode: DragMode) {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { mode, x: event.clientX, y: event.clientY, crop };
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!drag || !bounds || bounds.width < 1 || bounds.height < 1) return;
    const dx = ((event.clientX - drag.x) / bounds.width) * 100;
    const dy = ((event.clientY - drag.y) / bounds.height) * 100;
    setCrop(moveCrop(drag.crop, drag.mode, dx, dy));
  }

  function endDrag(event: PointerEvent<HTMLElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    dragRef.current = null;
  }

  function nudgeCrop(event: KeyboardEvent<HTMLElement>) {
    const key = event.key;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key)) return;
    event.preventDefault();
    const step = event.shiftKey ? 4 : 2;
    const dx = key === "ArrowLeft" ? -step : key === "ArrowRight" ? step : 0;
    const dy = key === "ArrowUp" ? -step : key === "ArrowDown" ? step : 0;
    setCrop((current) => moveCrop(current, event.shiftKey ? "se" : "move", dx, dy));
  }

  async function readPreview() {
    const preview = readRef.current;
    if (!preview || preview.width < 2) {
      setReadState("failed");
      setMessage("Add a photograph or capture the camera picture first.");
      return;
    }
    setReadState("reading");
    setProgress("Loading the text reader…");
    setMessage("");
    try {
      const result = await recogniseCard(preview, (value) => setProgress(`Reading the card… ${Math.round(value * 100)}%`));
      const clearEnough = result.confidence >= OCR_TEXT_FLOOR;
      const readingResult = readCardText(clearEnough ? result.text : "");
      setConfidence(Number.isFinite(result.confidence) ? Math.round(result.confidence) : null);
      setWarnings(readingResult.warnings);
      setCard((current) => ({
        ...current,
        name: readingResult.name,
        cardNumber: readingResult.cardNumber,
        game: readingResult.game || current.game,
        language: readingResult.language || current.language,
        setName: "",
        edition: "",
        finish: "",
        rarity: "",
        condition: "",
        catalogueId: null,
        confirmed: false
      }));
      setMatches([]);
      setSelected("");
      if (!clearEnough) {
        setReadState("failed");
        setMessage("The photograph was not clear enough to fill the card in. Rotate it, move the crop, or type the card.");
        setMatchNote("The fields were left blank because the reading was uncertain.");
      } else {
        setReadState("success");
        setMessage("The card text was read. Check the name, set, number, language, finish and condition before you save it.");
        setMatchNote("Check the recognised text, then search. The set, edition and finish stay blank until a confirmed match or you type them.");
      }
      setProgress("");
    } catch (error) {
      setProgress("");
      setReadState("failed");
      setMessage(error instanceof Error && /terminated|cancel/i.test(error.message) ? "The reading was cancelled." : "The card text could not be read. You can type it instead.");
    }
  }

  async function cancelReading() {
    await cancelCardRecognition();
    setReadState("failed");
    setProgress("");
    setMessage("The reading was cancelled.");
  }

  async function search() {
    if (searching) return;
    setSearching(true);
    setMessage("");
    setMatchNote("");
    try {
      const response = await fetch("/api/account/scan", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ game: card.game, name: card.name, setName: card.setName, cardNumber: card.cardNumber, language: card.language })
      });
      const body = await response.json();
      if (!response.ok) {
        setMatches([]);
        setReadState("failed");
        setMessage(body.error || "The card search failed.");
        return;
      }
      const found = Array.isArray(body.matches) ? body.matches as ScanMatch[] : [];
      const ranked = rankMatches(card, found);
      setMatches(ranked.ranked.map((item) => item.match));
      setSelected("");
      setSaved(false);
      setCard((current) => ({ ...current, catalogueId: null, confirmed: false }));
      setReadState("idle");
      setMatchNote(body.manual ? "This game has no connected catalogue provider. Choose a match from the shop catalogue, or keep what you typed." : ranked.reason);
    } catch {
      setMatches([]);
      setReadState("failed");
      setMessage("The card search failed.");
    } finally {
      setSearching(false);
    }
  }

  function chooseMatch(match: ScanMatch | null) {
    setSelected(match ? matchLabel(match) : "typed");
    setSaved(false);
    setCard((current) => match ? {
      ...current,
      catalogueId: match.catalogueId,
      game: match.game,
      name: match.name,
      setName: match.setName,
      cardNumber: match.cardNumber,
      language: match.language,
      edition: match.edition,
      finish: knownFinish(match.game, match.finish),
      rarity: match.rarity?.trim() ? match.rarity : "",
      confirmed: false
    } : { ...current, catalogueId: null, confirmed: false });
  }

  function priceOf(target: ConfirmedScan): { error: string } | { card: ConfirmedScan } {
    if (target !== card) return { card: target };
    const parsed = penceFromPounds(priceText);
    if ("error" in parsed) return parsed;
    return { card: { ...target, purchasePence: parsed.pence } };
  }

  function queueCard() {
    if (queue.length >= SCAN_BATCH_CAP) {
      setMessage(`The review queue holds ${SCAN_BATCH_CAP} cards. Save or remove one before adding another.`);
      return;
    }
    const priced = priceOf(card);
    if ("error" in priced) {
      setReadState("failed");
      setMessage(priced.error);
      return;
    }
    const item: QueueItem = { ...priced.card, id: `${Date.now()}`, status: priced.card.confirmed ? "Ready to review" : "Needs confirmation", duplicate: duplicateOf(priced.card, queue), allowDuplicate: false };
    setQueue((current) => [...current, item]);
    setCard(emptyCard());
    setMatches([]);
    setSelected("");
    setConfidence(null);
    setWarnings([]);
    setMatchNote("");
    setReadState("idle");
    sourceRef.current = null;
    setHasImage(false);
    setMessage("The card is in the review queue. It has not been saved.");
  }

  async function saveCollection(target: ConfirmedScan & { id?: string }, allowDuplicate: boolean) {
    if (saveLock.current) return;
    const priced = priceOf(target);
    if ("error" in priced) {
      setReadState("failed");
      setMessage(priced.error);
      return;
    }
    const ready = priced.card;
    const others = queue.filter((item) => item.id !== target.id);
    if (duplicateOf(ready, others) && !allowDuplicate) {
      setMessage("This printing is already in the review queue. Confirm that you want another copy before saving.");
      return;
    }
    const payload = collectionPayload(ready);
    if ("error" in payload) {
      setReadState("failed");
      setMessage(payload.error);
      return;
    }
    const fingerprint = JSON.stringify(payload.body);
    if (lastSaved.current === fingerprint) {
      setMessage("This card has already been added. Use Scan next card before saving it again.");
      return;
    }
    saveLock.current = true;
    setSaving(true);
    try {
      const response = await fetch("/api/account/collection", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload.body)
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "The card was not added to your collection.");
      lastSaved.current = fingerprint;
      setSaved(true);
      setCompleted(true);
      setReadState("success");
      setMessage("Added to your collection. It is not listed for sale.");
      setQueue((current) => current.map((item) => scanKey(item) === scanKey(ready) && item.name === ready.name ? { ...item, status: "Saved to the collection" } : item));
    } catch (error) {
      setReadState("failed");
      setMessage(error instanceof Error ? error.message : "The card was not added to your collection.");
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  function scanNext() {
    lastSaved.current = "";
    setSaved(false);
    setCompleted(false);
    setPriceText("");
    setCard(emptyCard());
    setMatches([]);
    setSelected("");
    setConfidence(null);
    setWarnings([]);
    setMatchNote("");
    setReadState("idle");
    setMessage("");
    sourceRef.current = null;
    setHasImage(false);
    document.getElementById("scan-photograph")?.scrollIntoView({ block: "start" });
  }

  function leaveScanner(event: { preventDefault(): void }) {
    event.preventDefault();
    stopCamera();
    window.location.assign("/account");
  }

  function prepareListing(target: ConfirmedScan) {
    const priced = priceOf(target);
    if ("error" in priced) {
      setReadState("failed");
      setMessage(priced.error);
      return;
    }
    const draft = listingDraft(priced.card);
    if ("error" in draft) {
      setMessage(draft.error);
      return;
    }
    sessionStorage.setItem(LISTING_DRAFT_KEY, JSON.stringify(draft.draft));
    stopCamera();
    window.location.assign("/account");
  }

  const statusClass = readState === "success" ? "scan-status is-ok" : camera === "denied" || camera === "missing" || camera === "failed" || readState === "failed" ? "scan-status is-bad" : "scan-status";
  const finishes = finishOptions(card.game);
  const finishValue = knownFinish(card.game, card.finish);
  const finishList = finishValue && !finishes.some((item) => item.value === finishValue) ? [...finishes, { value: finishValue, label: finishValue }] : finishes;
  const chosen = matches.find((match) => matchLabel(match) === selected) ?? null;
  const picture = authorisedScanImage(chosen?.imageUrl);
  const sourceList = MARKET_PRICE_SOURCES.length > 1 ? `${MARKET_PRICE_SOURCES.slice(0, -1).join(", ")} and ${MARKET_PRICE_SOURCES[MARKET_PRICE_SOURCES.length - 1]}` : MARKET_PRICE_SOURCES[0] ?? "";

  function changeCard(next: Partial<ConfirmedScan>, clearMatch = false) {
    setSaved(false);
    setCard((current) => ({ ...current, ...next, ...(clearMatch ? { catalogueId: null, confirmed: false } : {}) }));
  }

  return (
    <main className="account scan-page">
      <header className="scan-head">
        <a href="/account" onClick={leaveScanner}>Account</a>
        <h1>Card scanner <span className="scan-beta">Beta</span></h1>
        <p>Check every card yourself. The photograph stays on this device unless you later attach your own picture to a listing.</p>
        <p>The scanner does not authenticate a card, detect a counterfeit, or decide a professional grade. It does not choose normal, holo or reverse holo.</p>
        <nav className="scan-stages" aria-label="Scanner stages">
          <a href="#scan-photograph">1 Photograph</a>
          <a href="#scan-identify">2 Identify</a>
          <a href="#scan-confirm">3 Confirm</a>
        </nav>
      </header>
      {message ? <p className={statusClass} role={readState === "success" ? "status" : "alert"}>{message}</p> : null}
      {completed ? <div className="scan-actions"><button type="button" onClick={scanNext}>Scan next card</button></div> : null}
      <section className="account-panel scan-panel" id="scan-photograph">
        <h2>Photograph</h2>
        <p>Use the camera or upload a photograph. English text is the measured reading language. Other languages can be typed afterwards. The camera starts only when you ask, and it does not use the microphone or your location.</p>
        <div className="scan-actions">
          <button type="button" onClick={() => void startCamera()}>Use camera</button>
          <label className="scan-upload">
            Upload a photograph
            <input className="sr" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void useFile(event.target.files?.[0] ?? null); event.currentTarget.value = ""; }} />
          </label>
        </div>
        {camera === "starting" ? <p className="scan-status" role="status">Starting the camera…</p> : null}
        {camera === "live" ? (
          <>
            <div className="scan-stage">
              <video ref={videoRef} className="scan-video" playsInline muted />
              <div className="scan-guide-slot" aria-hidden="true"><div className="scan-guide" /></div>
              <p className="scan-guide-label">Fit the card inside the frame</p>
            </div>
            <div className="scan-actions">
              <button type="button" onClick={captureFrame}>Capture</button>
              <button type="button" className="scan-quiet" onClick={closeCamera}>Close camera</button>
            </div>
          </>
        ) : null}
        {camera !== "live" && hasImage ? (
          <>
            <div className="scan-stage" ref={stageRef}>
              <canvas ref={viewRef} className="scan-view" />
              <div
                className="scan-crop"
                style={{ left: `${crop.left}%`, top: `${crop.top}%`, width: `${crop.width}%`, height: `${crop.height}%` }}
                role="application"
                tabIndex={0}
                aria-label="Crop the card. Drag the frame, or use the arrow keys. Hold shift and an arrow key to resize it."
                onPointerDown={(event) => beginDrag(event, "move")}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onKeyDown={nudgeCrop}
              >
                {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                  <span
                    key={corner}
                    className={`scan-handle ${corner}`}
                    onPointerDown={(event) => beginDrag(event, corner)}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                  />
                ))}
              </div>
            </div>
            <div className="scan-actions">
              <button type="button" className="scan-quiet" onClick={() => rotate(-1)}>Rotate left</button>
              <button type="button" className="scan-quiet" onClick={() => rotate(1)}>Rotate right</button>
              <button type="button" className="scan-quiet" onClick={resetCrop}>Reset crop</button>
              <button type="button" className="scan-quiet" onClick={rescan}>Rescan</button>
            </div>
            <div className="scan-actions">
              <button type="button" disabled={reading} onClick={() => void readPreview()}>{reading ? "Reading…" : "Read this card"}</button>
              {reading ? <button type="button" className="scan-quiet" onClick={() => void cancelReading()}>Cancel reading</button> : null}
            </div>
          </>
        ) : null}
        <canvas ref={readRef} className="scan-read" aria-hidden="true" />
        {progress ? <p className="scan-status" role="status">{progress}</p> : null}
        {confidence != null ? <p>Text recognition confidence: {confidence}. This is not a grade and it is not proof of the printing.</p> : null}
        {warnings.map((warning) => <p key={warning}>{warning}</p>)}
      </section>
      <section className="account-panel scan-panel" id="scan-identify">
        <h2>Identify</h2>
        <p>Correct anything the reading missed. Search the shop catalogue, then choose the printing yourself.</p>
        <div className="scan-fields">
          <label className="scan-field">Game<select value={card.game} onChange={(event) => changeCard({ game: event.target.value }, true)}>{SALE_GAMES.map((game) => <option key={game}>{game}</option>)}</select></label>
          <label className="scan-field">Card name<input value={card.name} autoComplete="off" onChange={(event) => changeCard({ name: event.target.value }, true)} /></label>
          <label className="scan-field">Set<input value={card.setName} autoComplete="off" onChange={(event) => changeCard({ setName: event.target.value }, true)} /></label>
          <label className="scan-field">Collector number<input value={card.cardNumber} autoComplete="off" onChange={(event) => changeCard({ cardNumber: event.target.value }, true)} /></label>
          <label className="scan-field">Language<select value={card.language} onChange={(event) => changeCard({ language: event.target.value }, true)}><option value="">Choose a language</option>{languagesFor(card.game).map((language) => <option key={language}>{language}</option>)}</select></label>
        </div>
        <div className="scan-actions scan-find">
          <button type="button" disabled={searching} onClick={() => void search()}>{searching ? "Searching the catalogue…" : "Find matching cards"}</button>
        </div>
        {searching ? <p className="scan-status" role="status">Searching the catalogue…</p> : null}
        {matchNote ? <p role="status">{matchNote}</p> : null}
        {matches.length > 0 ? <div className="scan-results">{matches.map((match) => {
          const matchPicture = authorisedScanImage(match.imageUrl);
          const label = matchLabel(match);
          return (
            <button type="button" key={label} className={selected === label ? "scan-result is-selected" : "scan-result"} aria-pressed={selected === label} onClick={() => chooseMatch(match)}>
              {matchPicture ? <img src={matchPicture} alt="" width={52} height={72} /> : <span className="scan-portrait is-small">No authorised photograph</span>}
              <span>
                <strong>{match.name}</strong>
                <small>{[match.setName, match.cardNumber, match.language, match.finish || "Finish not recorded"].filter(Boolean).join(" · ")}</small>
                <small>{match.catalogueId ? "Shop catalogue" : "Not in the shop catalogue"}</small>
              </span>
            </button>
          );
        })}</div> : null}
        <button type="button" className={selected === "typed" ? "scan-result is-plain is-selected" : "scan-result is-plain"} aria-pressed={selected === "typed"} onClick={() => chooseMatch(null)}>
          <span>None of these. Keep what I typed.</span>
        </button>
      </section>
      <section className="account-panel scan-panel" id="scan-confirm">
        <h2>Confirm</h2>
        <p>The finish stays blank until you choose it or a confirmed printing already records it. Leave this blank if you are not sure.</p>
        <div className="scan-selected">
          <div className="scan-portrait">
            {picture ? <img src={picture} alt={`${chosen?.name ?? "Selected card"}${chosen?.setName ? `, ${chosen.setName}` : ""}`} width={168} height={234} /> : <span>No authorised photograph</span>}
          </div>
          <div>
            <h3>{card.name || "No card selected"}</h3>
            <p>{[card.game, card.setName, card.cardNumber, card.language].filter(Boolean).join(" · ") || "Choose a printing, or type the card."}</p>
            <p>{card.catalogueId ? "This printing is in the shop catalogue." : "This has not been linked to a shop catalogue printing."}</p>
          </div>
        </div>
        <div className="scan-fields">
          <label className="scan-field">Finish
            <select value={finishValue} onChange={(event) => changeCard({ finish: event.target.value, confirmed: false })}>
              <option value="">Not selected</option>
              {finishList.map((finish) => <option key={finish.value} value={finish.value}>{finish.label}</option>)}
            </select>
          </label>
          <RaritySelect variant="combo" game={card.game} value={card.rarity} onChange={(rarity) => changeCard({ rarity })} />
          <label className="scan-field">Condition
            <select value={card.condition} aria-describedby="scan-condition-help" onChange={(event) => changeCard({ condition: event.target.value })}>
              <option value="">Choose a condition</option>
              {SALE_CONDITIONS.map((condition) => <option key={condition} value={condition}>{condition}</option>)}
            </select>
            <small id="scan-condition-help">{card.condition ? CONDITION_HELP[card.condition] : "Choose a condition. The scanner does not decide one."}</small>
          </label>
          <div className="scan-field">
            <span id="scan-quantity-label">Quantity</span>
            <div className="scan-qty">
              <button type="button" aria-label="Decrease quantity" onClick={() => changeCard({ quantity: Math.max(1, card.quantity - 1) })}>−</button>
              <input aria-labelledby="scan-quantity-label" type="number" min={1} max={9999} inputMode="numeric" value={card.quantity} onChange={(event) => changeCard({ quantity: Number(event.target.value) })} />
              <button type="button" aria-label="Increase quantity" onClick={() => changeCard({ quantity: Math.min(9999, card.quantity + 1) })}>+</button>
            </div>
          </div>
          <label className="scan-field scan-span">Purchase price
            <input inputMode="decimal" autoComplete="off" placeholder="£2.50" value={priceText} onChange={(event) => { setSaved(false); setPriceText(event.target.value); }} />
            <small>Enter pounds and pence, such as £2.50. Leave this blank if you do not want to record a price.</small>
          </label>
        </div>
        <ul className="scan-condition-list">
          {SALE_CONDITIONS.map((condition) => <li key={condition}><strong>{condition}.</strong> {CONDITION_HELP[condition]}</li>)}
        </ul>
        <details className="scan-extra">
          <summary>Additional details</summary>
          <div className="scan-fields">
            <label className="scan-field">Edition<input value={card.edition} autoComplete="off" onChange={(event) => changeCard({ edition: event.target.value, confirmed: false })} /></label>
            <label className="scan-field">Notes<textarea value={card.notes} onChange={(event) => changeCard({ notes: event.target.value })} /></label>
          </div>
        </details>
        <label className="check-row"><input type="checkbox" checked={card.confirmed} onChange={(event) => changeCard({ confirmed: event.target.checked })} />I confirm this printing, including its language, edition and finish.</label>
        <div className="scan-actions scan-decide">
          <button type="button" disabled={saving} onClick={() => void saveCollection(card, false)}>{saving ? "Adding to your collection…" : "Add to my collection"}</button>
          <button type="button" disabled={saving} onClick={() => prepareListing(card)}>Prepare a listing</button>
          {card.catalogueId ? null : <button type="button" className="scan-quiet" onClick={queueCard}>Submit for review</button>}
        </div>
        {saved ? <p className="scan-status is-ok" role="status">Saved. You can scan the next card.</p> : null}
        <p>Preparing a listing fills the existing form and does not publish it. You still choose the condition, price, quantity and your own front and back photographs. Seller checks still apply. A catalogue picture is not used as the listing photo.</p>
        {EXTERNAL_MARKET_PRICES_ENABLED ? (
          <section className="scan-prices" aria-label="Market prices">
            <h3>Market prices</h3>
            <p>{sourceList} prices are not shown. No licensed price source is connected, and the scanner does not invent a price.</p>
          </section>
        ) : null}
      </section>
      <section className="account-panel scan-panel">
        <h2>Review queue</h2>
        <p>{queue.length} of {SCAN_BATCH_CAP}. Cards are read one at a time. Nothing here is saved until you choose it.</p>
        {queue.length === 0 ? <p>No cards are waiting.</p> : null}
        {queue.map((item) => <article className="scan-queue" key={item.id}>
          <h3>{item.name || "Unnamed card"}</h3>
          <p>{item.game} · {item.setName} · {item.cardNumber} · {item.language} {item.edition} {item.finish}</p>
          <p>{item.status}{item.duplicate ? ". This looks like another card in the queue." : ""}</p>
          {item.duplicate ? <label className="check-row"><input type="checkbox" checked={item.allowDuplicate} onChange={(event) => setQueue((current) => current.map((row) => row.id === item.id ? { ...row, allowDuplicate: event.target.checked } : row))} />Save this extra copy</label> : null}
          <div className="scan-actions">
            <button type="button" disabled={saving} onClick={() => void saveCollection(item, item.allowDuplicate)}>Save to collection</button>
            <button type="button" onClick={() => prepareListing(item)}>Prepare a listing</button>
            <button type="button" className="scan-quiet" onClick={() => setQueue((current) => current.filter((row) => row.id !== item.id))}>Remove</button>
          </div>
        </article>)}
      </section>
    </main>
  );
}

async function openCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    const missing = new DOMException("No camera was found.", "NotFoundError");
    throw missing;
  }
  try {
    return await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
  } catch (error) {
    if (error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "PermissionDeniedError")) throw error;
    try {
      return await navigator.mediaDevices.getUserMedia(CAMERA_FALLBACK);
    } catch (fallback) {
      if (fallback instanceof DOMException) throw fallback;
      throw error;
    }
  }
}

function cameraStateFor(name: string): CameraState {
  if (name === "NotAllowedError" || name === "PermissionDeniedError") return "denied";
  if (name === "NotFoundError" || name === "NotReadableError") return "missing";
  return "failed";
}

function fit(width: number, height: number) {
  const scale = Math.min(1, SCAN_MAX_EDGE / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function paint(view: HTMLCanvasElement | null, read: HTMLCanvasElement | null, source: HTMLCanvasElement | null, turns: number, crop: CropBox) {
  if (!view || !read) return;
  if (!source) {
    view.width = 0;
    view.height = 0;
    read.width = 0;
    read.height = 0;
    return;
  }
  const turned = turnCanvas(source, turns);
  view.width = turned.width;
  view.height = turned.height;
  view.getContext("2d")?.drawImage(turned, 0, 0);
  const cropped = cropCanvas(turned, crop);
  read.width = cropped.width;
  read.height = cropped.height;
  read.getContext("2d")?.drawImage(cropped, 0, 0);
}

function turnCanvas(source: HTMLCanvasElement, turns: number) {
  const quarter = ((turns % 4) + 4) % 4;
  if (quarter === 0) return source;
  const canvas = document.createElement("canvas");
  canvas.width = quarter % 2 === 0 ? source.width : source.height;
  canvas.height = quarter % 2 === 0 ? source.height : source.width;
  const context = canvas.getContext("2d");
  if (!context) return source;
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(quarter * Math.PI / 2);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

function cropCanvas(source: HTMLCanvasElement, crop: CropBox) {
  const left = clamp(source.width * crop.left / 100, 0, source.width - 1);
  const top = clamp(source.height * crop.top / 100, 0, source.height - 1);
  const width = clamp(source.width * crop.width / 100, 1, source.width - left);
  const height = clamp(source.height * crop.height / 100, 1, source.height - top);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  canvas.getContext("2d")?.drawImage(source, left, top, width, height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function moveCrop(crop: CropBox, mode: DragMode, dx: number, dy: number): CropBox {
  let { left, top, width, height } = crop;
  const min = 18;
  if (mode === "move") {
    left = clamp(left + dx, 0, 100 - width);
    top = clamp(top + dy, 0, 100 - height);
  } else {
    if (mode.includes("w")) {
      const nextLeft = clamp(left + dx, 0, left + width - min);
      width += left - nextLeft;
      left = nextLeft;
    }
    if (mode.includes("e")) width = clamp(width + dx, min, 100 - left);
    if (mode.includes("n")) {
      const nextTop = clamp(top + dy, 0, top + height - min);
      height += top - nextTop;
      top = nextTop;
    }
    if (mode.includes("s")) height = clamp(height + dy, min, 100 - top);
  }
  return { left, top, width, height };
}

function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value));
}

function matchLabel(match: ScanMatch) {
  return `${match.source}:${match.catalogueId ?? ""}:${match.name}:${match.setName}:${match.cardNumber}:${match.language}:${match.edition}:${match.finish}`;
}
