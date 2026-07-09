<div align="center">
  
<img src="https://res.cloudinary.com/dvc9eiqau/image/upload/v1783639341/Minimalist_logo_abstract_padlock__202607100220_m3ftkf.jpg" alt="7pop Banner" width="100%">

# 7pop
### *The Stateless, Polymorphic Cipher Sandbox.*

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Version](https://img.shields.io/badge/Version-1.0.0-blue.svg)]()
[![Built with Python & Vanilla JS](https://img.shields.io/badge/Built%20With-Python%20%7C%20Vanilla%20JS-3776AB?logo=python&logoColor=white)]()
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0%20(Frontend)-success.svg)]()
[![Cryptography](https://img.shields.io/badge/Cryptography-AES--256--GCM-red.svg)]()

> **7pop is a zero-knowledge, client-side encryption framework that leverages polymorphic code generation to turn decryption keys into unique, standalone executable scripts.**

<br>
</div>

---

## The Philosophy: Why 7pop?

Traditional encryption systems suffer from architectural centralization or massive client-side bloat. **7pop** solves this by completely separating the cryptographic engine from the decryption interface. 

7pop operates on two absolute principles:
1. **Zero-Knowledge Architecture:** The web frontend is completely stateless and contains absolutely **zero** cryptographic keys, logic, or dependencies. If a server hosts the frontend, it knows nothing about your data.
2. **The Key IS the Code:** Instead of generating a generic password or symmetric key file, 7pop dynamically compiles a unique, heavily obfuscated `decoder.js` for *every single file*. This JavaScript file serves as a self-contained Web Worker capable of decrypting its matching payload when dropped into the Sandbox.

---

## The "Kill Graph": Comparative Analysis

How does 7pop stack up against industry standards? 

| Metric | **7pop** | Cloud Encryption | VeraCrypt | PGP / GPG |
| :--- | :---: | :---: | :---: | :---: |
| **Setup Complexity** | ![](https://img.shields.io/badge/-Extremely_Low-success) | ![](https://img.shields.io/badge/-Low-success) | ![](https://img.shields.io/badge/-High-critical) | ![](https://img.shields.io/badge/-High-critical) |
| **Client-Side Execution** | ![](https://img.shields.io/badge/-Native_Browser-success) | ![](https://img.shields.io/badge/-Server_Side-critical) | ![](https://img.shields.io/badge/-Native_App-yellow) | ![](https://img.shields.io/badge/-Native_App-yellow) |
| **Polymorphic Keys** | ![](https://img.shields.io/badge/-Yes-success) | ![](https://img.shields.io/badge/-No-critical) | ![](https://img.shields.io/badge/-No-critical) | ![](https://img.shields.io/badge/-No-critical) |
| **Large File Handling** | ![](https://img.shields.io/badge/-Infinite_Streaming-success) | ![](https://img.shields.io/badge/-Network_Dependent-yellow) | ![](https://img.shields.io/badge/-Excellent-success) | ![](https://img.shields.io/badge/-RAM_Limited-yellow) |
| **Browser Independence** | ![](https://img.shields.io/badge/-100%25_Stateless-success) | ![](https://img.shields.io/badge/-Proprietary-critical) | ![](https://img.shields.io/badge/-N%2FA-critical) | ![](https://img.shields.io/badge/-N%2FA-critical) |

---

## Deep Dive: Architecture & How It Works

7pop utilizes a bifurcated approach to data security, operating in three distinct phases:

### 1. The Python Encryptor
Running purely locally on your secure machine, the CLI tool reads your source file (Video, PDF, Image) and encrypts it using standard **AES-256-GCM**. It derives unique Initialization Vectors (IVs) for every chunk to guarantee absolute cryptographic integrity and prevent overflow attacks.

### 2. Polymorphic Generation (`video.enc` + `decoder.js`)
Here is where 7pop shines. After creating the ciphertext (`video.enc`), the encryptor generates `decoder.js`. 
* **The Polymorphic Engine** injects meaningless mathematical dead code, randomizes function/variable identifiers, and offsets the byte-shift character deciphering sequence uniquely every time. 
* *Result:* Every `decoder.js` file is structurally and syntactically unique. This prevents signature-based extraction of the embedded AES key.

### 3. The Stateless Sandbox Execution
The user visits the retro Windows 95-themed web interface. They drag-and-drop both files into the browser. The browser dynamically mounts `decoder.js` as an isolated Web Worker, processes the ciphertext locally, and outputs the pristine file.

<details>
<summary><b><img src="https://img.shields.io/badge/-Technical_Deep_Dive-black?style=flat-square" align="center"> Zero-RAM Streaming (File System Access API)</b></summary>
<br>
Client-side web encryption traditionally struggles with large files (e.g. 5GB 4K videos) because it attempts to load the entire ArrayBuffer into browser RAM, resulting in inevitable heap exhaustion and crashes.<br><br>
<b>7pop mitigates this entirely:</b><br>
We utilize the modern <code>FileSystemWritableFileStream</code> API. When you upload your files, 7pop asks you where to save the output <i>before</i> decryption begins. As the polymorphic Web Worker decrypts each 1MB chunk, the main thread immediately streams that chunk directly to your hard drive and purges it from memory. <br><br>
This guarantees that RAM consumption remains flat (~20MB) regardless of whether you are decrypting a 10MB PDF or a 100GB Video archive. <i>(Note: Firefox/Safari seamlessly fallback to an optimized Blob accumulation strategy).</i>
</details>

---

## Getting Started & Usage

### Prerequisites
* Python 3.8+ (for encryption)
* A modern Chromium-based browser (Chrome, Edge, Brave) for optimal streaming, though Firefox/Safari are supported via fallback.

### Step 1: Encrypting Your File (Locally)
Clone the repository and run the encryptor script against your target file:

```bash
# Install cryptography dependency
pip install cryptography

# Run the encryptor
python encryptor.py /path/to/my_secret_file.pdf ./output_directory
```
*Output:* You will receive two files in your output directory: `video.enc` (the ciphertext) and `decoder.js` (the polymorphic executable key).

### Step 2: Decrypting via the Sandbox
1. Open `index.html` in your web browser. You will be greeted by the Windows 95 Retro UI.
2. **Drag and drop** `video.enc` into the **"Encrypted File"** dropzone.
3. **Drag and drop** `decoder.js` into the **"Decoder JS"** dropzone.
4. Click **"Decrypt & Download File"**.
5. You will be prompted to select a save destination. The browser will then rapidly stream the decrypted contents directly to your disk!

---

## Threat Model & Honest Security Disclaimers

7pop is a serious, functional cryptographic tool, but like all tools, it has a specific threat model. **Please read this carefully.**

> <img src="https://img.shields.io/badge/-WARNING-red" align="center"> **The Rule of Secure Transmission**
> The fundamental security of 7pop relies upon **Channel Separation**. 
> You **MUST NOT** send the `video.enc` and `decoder.js` files through the same communication channel. 

* **The Threat:** If a malicious actor intercepts *both* files, they possess the lock and the key, and the file is compromised. 
* **The Solution:** Send the `.enc` file via a public or monitored channel (e.g., Email, Cloud Drive, Discord), and send the `decoder.js` file through an ephemeral, highly secure channel (e.g., Signal, Matrix, physical USB drive). 

Because the `decoder.js` is structurally distinct and highly obfuscated every time, automated cloud scanners and DPI (Deep Packet Inspection) filters cannot correlate the two files or extract the key in transit.

---

## Contribution & License

We believe that privacy is a fundamental human right, and cryptography should be accessible, stateless, and fun. 

Contributions are welcome! Whether you're optimizing the Web Worker loop, adding support for new fallback APIs, or expanding the polymorphic Python generator, please feel free to open an issue or submit a pull request.

**License:** Distributed under the MIT License. See `LICENSE` for more information.

<br>

<div align="center">
  <i>"Privacy is necessary for an open society in the electronic age."</i> — A Cypherpunk's Manifesto
</div>
