/* client-side encryption and polymorphic generator for 7pop */

const inputVideo = document.getElementById('input-video');
const dzVideo = document.getElementById('dz-video');
const videoName = document.getElementById('video-name');
const btnEncrypt = document.getElementById('btn-encrypt');
const progressWrapper = document.getElementById('progress-wrapper');
const progressBar = document.getElementById('progress-bar');
const progressStatus = document.getElementById('progress-status');
const progressPercentage = document.getElementById('progress-percentage');
const statProcessed = document.getElementById('stat-processed');
const statSpeed = document.getElementById('stat-speed');
const errorBanner = document.getElementById('error-banner');
const successBanner = document.getElementById('success-banner');

const CHUNK_SIZE = 1024 * 1024; // 1MB
let videoFile = null;

// Setup Drag & Drop event bindings
setupDropzone(dzVideo, inputVideo, (file) => {
    videoFile = file;
    videoName.innerText = `${file.name} (${(file.size / (1024*1024)).toFixed(2)} MB)`;
    videoName.style.display = 'block';
    btnEncrypt.disabled = false;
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

function readSlice(file, start, end) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(file.slice(start, end));
    });
}

function deriveChunkIv(baseIv, index) {
    if (index > 0xFFFFFFFF) {
        throw new Error("Chunk index exceeds IV derivation limit.");
    }
    const iv = new Uint8Array(baseIv);
    let carry = index;
    for (let i = iv.length - 1; i >= 0; i--) {
        if (carry === 0) break;
        const val = iv[i] + carry;
        iv[i] = val & 255;
        carry = Math.floor(val / 256);
    }
    return iv;
}

function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* Polymorphic JS Engine */

function generateIdentifiers(names) {
    const mapping = {};
    const used = new Set();
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    for (const name of names) {
        while (true) {
            const len = Math.floor(Math.random() * 7) + 6; // 6 to 12 chars
            let ident = '_' + Array.from({length: len}, () => chars[Math.floor(Math.random() * chars.length)]).join('');
            if (isNaN(ident[1]) && !used.has(ident)) {
                used.add(ident);
                mapping[name] = ident;
                break;
            }
        }
    }
    return mapping;
}

function makeDeadCode() {
    const varName = "_" + Array.from({length: 8}, () => String.fromCharCode(Math.floor(Math.random() * 26) + 97)).join('');
    const ops = [
        `const ${varName} = Math.floor(Math.sin(${Math.floor(Math.random()*10)+1}) * Math.cos(${Math.floor(Math.random()*10)+1}));`,
        `const ${varName} = 'polymorphic_flow_check'.split('').reverse().join('');`,
        `let ${varName} = 0; for(let i=0; i<${Math.floor(Math.random()*4)+2}; i++) { ${varName} += i; }`,
        `const ${varName} = Array.from({length: 5}, (_, i) => i * 2).reduce((a, b) => a + b, 0);`,
        `let ${varName} = ${Math.floor(Math.random()*41)+10}; if (${varName} % 2 === 0) { ${varName} /= 2; } else { ${varName} = ${varName} * 3 + 1; }`
    ];
    return ops[Math.floor(Math.random() * ops.length)];
}

function makeDeadFunction() {
    const funcName = "_" + Array.from({length: 8}, () => String.fromCharCode(Math.floor(Math.random() * 26) + 97)).join('');
    const p1 = "_" + Array.from({length: 8}, () => String.fromCharCode(Math.floor(Math.random() * 26) + 97)).join('');
    const p2 = "_" + Array.from({length: 8}, () => String.fromCharCode(Math.floor(Math.random() * 26) + 97)).join('');
    return `function ${funcName}(${p1}, ${p2}) { return (${p1} || 0) + (${p2} || 0) + ${Math.floor(Math.random()*100)+1}; }`;
}

function obfuscateStr(s) {
    const choice = Math.random() < 0.5 ? 1 : 2;
    if (choice === 1) {
        return '"' + Array.from(s, c => '\\x' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('') + '"';
    } else {
        return "String.fromCharCode(" + Array.from(s, c => c.charCodeAt(0)).join(",") + ")";
    }
}

function obfuscateInt(val) {
    const choice = Math.floor(Math.random() * 3) + 1;
    if (choice === 1) {
        return "0x" + val.toString(16);
    } else if (choice === 2) {
        const offset = Math.floor(Math.random() * 20) + 1;
        return `(${val + offset} - ${offset})`;
    } else {
        if (val === 256) return "(1 << 8)";
        if (val === 255) return "((1 << 8) - 1)";
        if (val === 0) return "((1 << 1) - 2)";
        if (val === 1) return "((1 << 1) - 1)";
        return val.toString();
    }
}

function obfuscateJsWithLoader(plain_js) {
    const shift = Math.floor(Math.random() * 25) + 20; // Shift is at least 20
    const encryptedChars = Array.from(plain_js, c => c.charCodeAt(0) + shift);
    const loaderNames = ["encArr", "shftVal", "decStr", "idxVar", "runner"];
    const l_idents = generateIdentifiers(loaderNames);
    
    const arrChoice = Math.random() < 0.5 ? 1 : 2;
    let arrStr;
    if (arrChoice === 1) {
        arrStr = "[" + encryptedChars.join(",") + "]";
    } else {
        arrStr = "[" + encryptedChars.map(x => "0x" + x.toString(16)).join(",") + "]";
    }
    
    const loader = `(function(){
    ${makeDeadCode()}
    const ${l_idents['encArr']} = ${arrStr};
    const ${l_idents['shftVal']} = ${shift} - 15;
    let ${l_idents['decStr']} = "";
    ${makeDeadCode()}
    for (let ${l_idents['idxVar']} = 0; ${l_idents['idxVar']} < ${l_idents['encArr']}.length; ${l_idents['idxVar']}++) {
        ${l_idents['decStr']} += String.fromCharCode(${l_idents['encArr']}[${l_idents['idxVar']}] - ${l_idents['shftVal']} - 15);
    }
    const ${l_idents['runner']} = new Function(${l_idents['decStr']});
    ${l_idents['runner']}();
})();`;
    return loader;
}

function generatePolymorphicJs(key, baseIv) {
    const names = [
        "KEY_BYTES_FUNC", "BASE_IV_FUNC", "GET_CHUNK_IV_FUNC", "IMPORT_KEY_FUNC", "DECRYPT_CHUNK_FUNC",
        "MESSAGE_HANDLER_FUNC", "PARAM_E", "VAR_INDEX", "VAR_DATA", "VAR_RAW_KEY", "VAR_KEY",
        "VAR_IV_INST", "VAR_DECRYPTED", "VAR_ERR", "PARAM_BASE_IV", "PARAM_INDEX", "VAR_IV", "VAR_CARRY",
        "VAR_I", "VAR_VAL", "PARAM_RAW_KEY_IN", "PARAM_KEY_IN", "PARAM_IV_IN", "PARAM_CIPHERTEXT_IN"
    ];
    
    const idents = generateIdentifiers(names);
    const keyLit = "[" + Array.from(key).join(",") + "]";
    const ivLit = "[" + Array.from(baseIv).join(",") + "]";
    
    const str_raw = obfuscateStr("raw");
    const str_aes_gcm = obfuscateStr("AES-GCM");
    const str_decrypt = obfuscateStr("decrypt");
    
    const num_zero = obfuscateInt(0);
    const num_one = obfuscateInt(1);
    const num_255 = obfuscateInt(255);
    const num_256 = obfuscateInt(256);
    
    const blocks = [];
    
    blocks.push(`self.onmessage = ${idents['MESSAGE_HANDLER_FUNC']};`);
    
    blocks.push(`function ${idents['KEY_BYTES_FUNC']}() {
    ${makeDeadCode()}
    return ${keyLit};
}`);
    
    blocks.push(`function ${idents['BASE_IV_FUNC']}() {
    ${makeDeadCode()}
    return ${ivLit};
}`);
    
    blocks.push(`function ${idents['GET_CHUNK_IV_FUNC']}(${idents['PARAM_BASE_IV']}, ${idents['PARAM_INDEX']}) {
    const ${idents['VAR_IV']} = new Uint8Array(${idents['PARAM_BASE_IV']});
    let ${idents['VAR_CARRY']} = ${idents['PARAM_INDEX']};
    ${makeDeadCode()}
    for (let ${idents['VAR_I']} = ${idents['VAR_IV']}.length - ${num_one}; ${idents['VAR_I']} >= ${num_zero}; ${idents['VAR_I']}--) {
        if (${idents['VAR_CARRY']} === ${num_zero}) break;
        const ${idents['VAR_VAL']} = ${idents['VAR_IV']}[${idents['VAR_I']}] + ${idents['VAR_CARRY']};
        ${idents['VAR_IV']}[${idents['VAR_I']}] = ${idents['VAR_VAL']} & ${num_255};
        ${idents['VAR_CARRY']} = Math.floor(${idents['VAR_VAL']} / ${num_256});
    }
    ${makeDeadCode()}
    return ${idents['VAR_IV']};
}`);
    
    blocks.push(`async function ${idents['IMPORT_KEY_FUNC']}(${idents['PARAM_RAW_KEY_IN']}) {
    ${makeDeadCode()}
    return crypto.subtle.importKey(
        ${str_raw},
        ${idents['PARAM_RAW_KEY_IN']},
        { name: ${str_aes_gcm} },
        false,
        [${str_decrypt}]
    );
}`);
    
    blocks.push(`async function ${idents['DECRYPT_CHUNK_FUNC']}(${idents['PARAM_KEY_IN']}, ${idents['PARAM_IV_IN']}, ${idents['PARAM_CIPHERTEXT_IN']}) {
    ${makeDeadCode()}
    return crypto.subtle.decrypt(
        { name: ${str_aes_gcm}, iv: ${idents['PARAM_IV_IN']} },
        ${idents['PARAM_KEY_IN']},
        ${idents['PARAM_CIPHERTEXT_IN']}
    );
}`);
    
    blocks.push(`async function ${idents['MESSAGE_HANDLER_FUNC']}(${idents['PARAM_E']}) {
    const { index: ${idents['VAR_INDEX']}, data: ${idents['VAR_DATA']} } = ${idents['PARAM_E']}.data;
    try {
        ${makeDeadCode()}
        const ${idents['VAR_RAW_KEY']} = new Uint8Array(${idents['KEY_BYTES_FUNC']}());
        ${makeDeadCode()}
        const ${idents['VAR_KEY']} = await ${idents['IMPORT_KEY_FUNC']}(${idents['VAR_RAW_KEY']});
        const ${idents['VAR_IV_INST']} = ${idents['GET_CHUNK_IV_FUNC']}(${idents['BASE_IV_FUNC']}(), ${idents['VAR_INDEX']});
        ${makeDeadCode()}
        const ${idents['VAR_DECRYPTED']} = await ${idents['DECRYPT_CHUNK_FUNC']}(${idents['VAR_KEY']}, ${idents['VAR_IV_INST']}, ${idents['VAR_DATA']});
        self.postMessage({ success: true, index: ${idents['VAR_INDEX']}, data: ${idents['VAR_DECRYPTED']} }, [${idents['VAR_DECRYPTED']}]);
    } catch (${idents['VAR_ERR']}) {
        self.postMessage({ success: false, index: ${idents['VAR_INDEX']}, error: ${idents['VAR_ERR']}.toString() });
    }
}`);
    
    // Inject randomly generated unused global dead functions
    const deadFuncCount = Math.floor(Math.random() * 3) + 2; // 2 to 4
    for (let i = 0; i < deadFuncCount; i++) {
        blocks.push(makeDeadFunction());
    }
    
    // Shuffle blocks
    shuffleArray(blocks);
    
    const plainJs = blocks.join("\n\n");
    return obfuscateJsWithLoader(plainJs);
}

function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}

/* Encryption Execution */

btnEncrypt.addEventListener('click', async () => {
    if (!videoFile) return;

    errorBanner.style.display = 'none';
    successBanner.style.display = 'none';
    progressWrapper.style.display = 'block';
    btnEncrypt.disabled = true;
    inputVideo.disabled = true;

    try {
        const totalSize = videoFile.size;
        
        // Safety check to prevent cryptographic IV overflow
        const totalChunks = Math.ceil(totalSize / CHUNK_SIZE);
        if (totalChunks > 0xFFFFFFFF) {
            throw new Error("File size is too large: exceeds max allowed chunk count (4,294,967,295) to prevent IV overflow.");
        }

        progressStatus.innerText = 'Generating cryptokeys...';
        const keyBytes = crypto.getRandomValues(new Uint8Array(32));
        const baseIv = crypto.getRandomValues(new Uint8Array(12));

        const cryptoKey = await crypto.subtle.importKey(
            "raw",
            keyBytes,
            { name: "AES-GCM" },
            false,
            ["encrypt"]
        );

        // JSON metadata header creation
        progressStatus.innerText = 'Preparing metadata header...';
        const metadata = {
            name: videoFile.name,
            type: videoFile.type || "video/mp4"
        };
        const metadataStr = JSON.stringify(metadata);
        const encoder = new TextEncoder();
        const metadataBytes = encoder.encode(metadataStr);

        const headerLength = metadataBytes.byteLength;
        const headerBuffer = new ArrayBuffer(4);
        const headerView = new DataView(headerBuffer);
        headerView.setUint32(0, headerLength, false); // big-endian 4-byte

        // Format: [4B magic '7POP'] [1B version 0x01] [4B header length] [JSON bytes] ...
        const magicBytes = new TextEncoder().encode("7POP");
        const versionByte = new Uint8Array([1]);

        const outParts = [];
        outParts.push(magicBytes);
        outParts.push(versionByte);
        outParts.push(headerBuffer);
        outParts.push(metadataBytes);

        let offset = 0;
        let chunkIndex = 0;
        const startTime = performance.now();

        while (offset < totalSize) {
            const end = Math.min(offset + CHUNK_SIZE, totalSize);
            progressStatus.innerText = `Encrypting block ${chunkIndex + 1}...`;
            
            const sliceBuffer = await readSlice(videoFile, offset, end);
            const chunkIv = deriveChunkIv(baseIv, chunkIndex);
            
            const ciphertext = await crypto.subtle.encrypt(
                { name: "AES-GCM", iv: chunkIv },
                cryptoKey,
                sliceBuffer
            );

            // Length header: 4-byte big-endian
            const header = new ArrayBuffer(4);
            const view = new DataView(header);
            view.setUint32(0, ciphertext.byteLength, false);

            outParts.push(header);
            outParts.push(ciphertext);

            offset = end;
            chunkIndex++;

            // Progress stats
            const elapsedSeconds = (performance.now() - startTime) / 1000;
            const progress = Math.min((offset / totalSize) * 100, 100);
            progressBar.style.width = `${progress}%`;
            progressPercentage.innerText = `${Math.round(progress)}%`;
            statProcessed.innerText = `Processed: ${(offset / (1024*1024)).toFixed(1)}MB / ${(totalSize / (1024*1024)).toFixed(1)}MB`;
            
            if (elapsedSeconds > 0) {
                const mbPerSecond = (offset / (1024*1024)) / elapsedSeconds;
                statSpeed.innerText = `Speed: ${mbPerSecond.toFixed(1)} MB/s`;
            }
            
            await new Promise(r => setTimeout(r, 0));
        }

        progressStatus.innerText = 'Creating polymorphic worker...';
        const polymorphicJs = generatePolymorphicJs(keyBytes, baseIv);
        const decoderBlob = new Blob([polymorphicJs], { type: 'application/javascript' });
        const videoEncBlob = new Blob(outParts, { type: 'application/octet-stream' });

        triggerDownload(videoEncBlob, 'video.enc');
        
        setTimeout(() => {
            triggerDownload(decoderBlob, 'decoder.js');
            successBanner.style.display = 'block';
            progressWrapper.style.display = 'none';
            btnEncrypt.disabled = false;
            inputVideo.disabled = false;
        }, 500);

    } catch (err) {
        console.error(err);
        const errorText = document.getElementById('error-text');
        errorText.innerText = `Encryption failed: ${err.message}`;
        errorBanner.style.display = 'block';
        progressWrapper.style.display = 'none';
        btnEncrypt.disabled = false;
        inputVideo.disabled = false;
    }
});
