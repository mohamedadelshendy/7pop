const inputVideo = document.getElementById('input-video');
const inputDecoder = document.getElementById('input-decoder');
const btnDecrypt = document.getElementById('btn-decrypt');

const dzVideo = document.getElementById('dz-video');
const dzDecoder = document.getElementById('dz-decoder');

const videoName = document.getElementById('video-name');
const decoderName = document.getElementById('decoder-name');

const progressWrapper = document.getElementById('progress-wrapper');
const progressBar = document.getElementById('progress-bar');
const progressStatus = document.getElementById('progress-status');
const progressPercentage = document.getElementById('progress-percentage');
const statProcessed = document.getElementById('stat-processed');
const statSpeed = document.getElementById('stat-speed');

const errorBanner = document.getElementById('error-banner');
const errorText = document.getElementById('error-text');
const successBanner = document.getElementById('success-banner');

let videoFile = null;
let decoderFile = null;

// Setup Drag & Drop event bindings
setupDropzone(dzVideo, inputVideo, (file) => {
    videoFile = file;
    videoName.innerText = `${file.name} (${(file.size / (1024*1024)).toFixed(2)} MB)`;
    videoName.style.display = 'block';
    checkReady();
});

setupDropzone(dzDecoder, inputDecoder, (file) => {
    decoderFile = file;
    decoderName.innerText = file.name;
    decoderName.style.display = 'block';
    checkReady();
});

function setupDropzone(element, input, onFileSelect) {
    element.addEventListener('click', (e) => {
        if (e.target !== input) {
            input.click();
        }
    });
    
    input.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            element.classList.add('filled');
            onFileSelect(e.target.files[0]);
        }
    });

    element.addEventListener('dragover', (e) => {
        e.preventDefault();
        element.classList.add('dragover');
    });

    element.addEventListener('dragleave', () => {
        element.classList.remove('dragover');
    });

    element.addEventListener('drop', (e) => {
        e.preventDefault();
        element.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            element.classList.add('filled');
            input.files = e.dataTransfer.files;
            onFileSelect(e.dataTransfer.files[0]);
        }
    });
}

function checkReady() {
    if (videoFile && decoderFile) {
        btnDecrypt.disabled = false;
    } else {
        btnDecrypt.disabled = true;
    }
}

function readSlice(file, start, end) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(file.slice(start, end));
    });
}

const MAX_HEADER_LENGTH = 256 * 1024;     // 256KB
const MAX_CHUNK_LENGTH = 8 * 1024 * 1024;  // 8MB

const MIME_WHITELIST = [
    'video/mp4',
    'video/webm',
    'video/x-matroska',
    'video/ogg',
    'video/quicktime',
    'video/3gpp',
    'video/mpeg',
    'video/x-msvideo',
    'video/x-flv',
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/svg+xml',
    'image/webp',
    'image/gif'
];

btnDecrypt.addEventListener('click', async () => {
    if (!videoFile || !decoderFile) return;

    // Reset UI
    errorBanner.style.display = 'none';
    successBanner.style.display = 'none';
    progressWrapper.style.display = 'block';
    btnDecrypt.disabled = true;
    inputVideo.disabled = true;
    inputDecoder.disabled = true;

    let worker = null;
    let decoderUrl = null;
    let writable = null;

    try {
        const totalSize = videoFile.size;
        
        // 1. Read and verify Magic Number (4 bytes) + Version (1 byte)
        progressStatus.innerText = 'Verifying file format...';
        if (totalSize < 5) {
            throw new Error("Invalid file: too small to contain file signature.");
        }
        
        const sigBuffer = await readSlice(videoFile, 0, 5);
        const sigView = new Uint8Array(sigBuffer);
        const magic = String.fromCharCode(sigView[0], sigView[1], sigView[2], sigView[3]);
        const version = sigView[4];
        
        if (magic !== "7POP" || version !== 1) {
            throw new Error("Invalid File Format: Incorrect magic number or version.");
        }

        // 2. Read metadata header
        progressStatus.innerText = 'Reading File Metadata...';
        if (totalSize < 9) {
            throw new Error("Invalid file: too small to contain metadata header length.");
        }
        
        // Read 4-byte header length
        const lengthBuffer = await readSlice(videoFile, 5, 9);
        const view = new DataView(lengthBuffer);
        const headerLength = view.getUint32(0, false); // big-endian
        
        // Strict Bounds Checking on metadata header size
        if (headerLength < 1 || headerLength > MAX_HEADER_LENGTH) {
            throw new Error(`Invalid file: Metadata header length (${headerLength}) is out of bounds (1B - 256KB).`);
        }
        
        if (totalSize < 9 + headerLength) {
            throw new Error("Invalid file: metadata header is truncated.");
        }
        
        // Read header JSON bytes
        const jsonBuffer = await readSlice(videoFile, 9, 9 + headerLength);
        const jsonStr = new TextDecoder().decode(jsonBuffer);
        const metadata = JSON.parse(jsonStr);
        let metadataName = metadata.name || "video.mp4";
        
        // Strict File Name Sanitization
        metadataName = metadataName.replace(/[^a-zA-Z0-9.\-_]/g, "");
        const extMatch = metadataName.match(/\.([^.]+)$/);
        let ext = extMatch ? extMatch[1].toLowerCase() : "";
        const EXT_WHITELIST = ["mp4", "webm", "mkv", "avi", "mov", "ogg", "pdf", "png", "jpg", "jpeg", "svg", "webp", "gif"];
        
        if (!ext || !EXT_WHITELIST.includes(ext)) {
            // Force safe extension
            metadataName = metadataName.substring(0, metadataName.length - ext.length - (ext ? 1 : 0)) + ".mp4";
        }
        
        // Sanitize & Whitelist MIME type
        let metadataType = metadata.type || "video/mp4";
        if (!MIME_WHITELIST.includes(metadataType.toLowerCase())) {
            console.warn(`Unrecognized or untrusted MIME type "${metadataType}". Falling back to video/mp4.`);
            metadataType = "video/mp4";
        }
        
        // 3. Select save location using FileSystem Access API OR Fallback
        progressStatus.innerText = 'Preparing Save Location...';
        let fileHandle;
        let isFallback = false;
        let fallbackChunks = [];

        if ('showSaveFilePicker' in window) {
            try {
                fileHandle = await window.showSaveFilePicker({
                    suggestedName: metadataName,
                    types: [{
                        description: 'Decrypted File',
                        accept: {
                            [metadataType]: [`.${metadataName.split('.').pop()}`]
                        }
                    }]
                });
                writable = await fileHandle.createWritable();
            } catch (pickerErr) {
                // User cancelled the dialog or it is not supported
                console.log("Save file picker was cancelled or failed", pickerErr);
                progressWrapper.style.display = 'none';
                btnDecrypt.disabled = false;
                inputVideo.disabled = false;
                inputDecoder.disabled = false;
                return;
            }
        } else {
            isFallback = true;
            console.log("showSaveFilePicker not supported. Using fallback Blob download.");
        }
        
        // 4. Initialize Worker from decoder.js
        progressStatus.innerText = 'Initializing Polymorphic Worker...';
        const decoderText = await decoderFile.text();
        const decoderBlob = new Blob([decoderText], { type: 'application/javascript' });
        decoderUrl = URL.createObjectURL(decoderBlob);
        
        worker = new Worker(decoderUrl);

        let offset = 9 + headerLength;
        let chunkIndex = 0;
        const startTime = performance.now();

        // Calculate expected number of chunks and protect against IV overflow
        const payloadSize = totalSize - offset;
        const estimatedChunks = Math.ceil(payloadSize / (1024 * 1024)); // roughly based on 1MB block size
        if (estimatedChunks > 0xFFFFFFFF) {
            throw new Error("Safe IV Threshold exceeded: too many chunks would cause IV reuse/overflow.");
        }

        // Setup chunk stream processing
        await new Promise((resolve, reject) => {
            worker.onmessage = async (e) => {
                const { success, index, data, error } = e.data;
                if (!success) {
                    reject(new Error(`Worker decryption failure at block ${index}: ${error || 'Unknown error'}`));
                    return;
                }

                // Strict validation on worker-returned buffer size to protect main thread
                if (data.byteLength > MAX_CHUNK_LENGTH + 32) {
                    reject(new Error(`Worker returned abnormally large chunk buffer of size ${data.byteLength} bytes.`));
                    return;
                }

                // Immediately write decrypted chunk to FileSystem stream or fallback array
                try {
                    if (!isFallback) {
                        await writable.write(data);
                    } else {
                        fallbackChunks.push(data);
                    }
                } catch (writeErr) {
                    reject(new Error(`Failed to write chunk: ${writeErr.message}`));
                    return;
                }

                // Calculate speeds and update UI
                const elapsedSeconds = (performance.now() - startTime) / 1000;
                const processedBytes = offset - (9 + headerLength);
                const progress = Math.min((offset / totalSize) * 100, 100);
                
                progressBar.style.width = `${progress}%`;
                progressPercentage.innerText = `${Math.round(progress)}%`;
                statProcessed.innerText = `Processed: ${(processedBytes / (1024*1024)).toFixed(1)}MB / ${((totalSize - (9 + headerLength)) / (1024*1024)).toFixed(1)}MB`;
                
                if (elapsedSeconds > 0) {
                    const mbPerSecond = (processedBytes / (1024*1024)) / elapsedSeconds;
                    statSpeed.innerText = `Speed: ${mbPerSecond.toFixed(1)} MB/s`;
                }

                // Send next chunk
                try {
                    await processNext();
                } catch (err) {
                    reject(err);
                }
            };

            worker.onerror = (e) => {
                reject(new Error(`Worker execution error: ${e.message}`));
            };

            async function processNext() {
                if (offset >= totalSize) {
                    // All chunks processed!
                    resolve();
                    return;
                }

                if (offset + 4 > totalSize) {
                    reject(new Error("Corrupted file error: Incomplete size header block."));
                    return;
                }

                // Read 4-byte chunk size
                const sizeBuffer = await readSlice(videoFile, offset, offset + 4);
                const view = new DataView(sizeBuffer);
                const chunkLength = view.getUint32(0, false); // big-endian
                offset += 4;

                // Strict bounds checking on chunk size
                if (chunkLength < 1 || chunkLength > MAX_CHUNK_LENGTH) {
                    reject(new Error(`Invalid file: Chunk length (${chunkLength}) is out of bounds (1B - 8MB).`));
                    return;
                }

                if (offset + chunkLength > totalSize) {
                    reject(new Error(`Corrupted file error: Chunk length (${chunkLength}) exceeds file size boundaries.`));
                    return;
                }

                // Read the chunk ciphertext
                progressStatus.innerText = `Decrypting block ${chunkIndex + 1}...`;
                const chunkBuffer = await readSlice(videoFile, offset, offset + chunkLength);
                offset += chunkLength;

                // Send chunk to worker (with zero-copy transfer)
                worker.postMessage({ index: chunkIndex, data: chunkBuffer }, [chunkBuffer]);
                chunkIndex++;
            }

            // Start first chunk
            processNext().catch(reject);
        });

        // Close FileSystem writable stream or Trigger Fallback Download
        progressStatus.innerText = 'Finalizing file writing...';
        if (!isFallback) {
            await writable.close();
            writable = null;
        } else {
            const finalBlob = new Blob(fallbackChunks, { type: metadataType });
            const url = URL.createObjectURL(finalBlob);
            const a = document.createElement('a');
            a.href = url;
            a.download = metadataName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        }

        // Show Success
        successBanner.style.display = 'block';
        progressWrapper.style.display = 'none';

    } catch (err) {
        console.error(err);
        errorText.innerText = err.message;
        errorBanner.style.display = 'flex';
        progressWrapper.style.display = 'none';
    } finally {
        if (typeof fallbackChunks !== 'undefined') {
            fallbackChunks = null;
        }
        // If writable stream is still open, try to close it safely
        if (writable) {
            try {
                await writable.close();
            } catch (_) {}
        }
        // IMMEDIATE DESTRUCTION OF CRYPTOGRAPHY ENGINE & TEMPORARY DATA
        if (worker) {
            worker.terminate();
            console.log("[Security Cleanup] Web Worker terminated successfully.");
        }
        if (decoderUrl) {
            URL.revokeObjectURL(decoderUrl);
            console.log("[Security Cleanup] Worker Blob URL revoked.");
        }
        
        // Allow user to upload other files
        btnDecrypt.disabled = false;
        inputVideo.disabled = false;
        inputDecoder.disabled = false;
    }
});
