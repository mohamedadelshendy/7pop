import os
import sys
import time
import random
import string
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

# Configurable chunk size: 1MB (1,048,576 bytes)
CHUNK_SIZE = 1024 * 1024

def generate_identifiers(names):
    """
    Generates unique random JS identifier names for polymorphism.
    """
    mapping = {}
    used = set()
    for name in names:
        while True:
            # Identifier starts with a letter, length 6-12
            ident = "_" + "".join(random.choices(string.ascii_lowercase + string.digits, k=random.randint(6, 12)))
            if ident[1].isalpha() and ident not in used:
                used.add(ident)
                mapping[name] = ident
                break
    return mapping

def make_dead_code():
    """
    Generates meaningless, harmless JS math and logic statements to insert as dead code.
    """
    var_name = "_" + "".join(random.choices(string.ascii_lowercase, k=8))
    ops = [
        f"const {var_name} = Math.floor(Math.sin({random.randint(1,10)}) * Math.cos({random.randint(1,10)}));",
        f"const {var_name} = 'polymorphic_flow_check'.split('').reverse().join('');",
        f"let {var_name} = 0; for(let i=0; i<{random.randint(2,5)}; i++) {{ {var_name} += i; }}",
        f"const {var_name} = Array.from({{length: 5}}, (_, i) => i * 2).reduce((a, b) => a + b, 0);",
        f"let {var_name} = {random.randint(10,50)}; if ({var_name} % 2 === 0) {{ {var_name} /= 2; }} else {{ {var_name} = {var_name} * 3 + 1; }}"
    ]
    return random.choice(ops)

def make_dead_function():
    """
    Generates a meaningless, non-executing function to insert in the global scope.
    """
    func_name = "_" + "".join(random.choices(string.ascii_lowercase, k=8))
    p1 = "_" + "".join(random.choices(string.ascii_lowercase, k=8))
    p2 = "_" + "".join(random.choices(string.ascii_lowercase, k=8))
    return f"function {func_name}({p1}, {p2}) {{ return ({p1} || 0) + ({p2} || 0) + {random.randint(1, 100)}; }}"

def obfuscate_str(s: str) -> str:
    """
    Randomly obfuscates a string to avoid simple signature extraction.
    """
    choice = random.choice([1, 2])
    if choice == 1:
        # Hex escaping
        return '"' + "".join(f"\\x{ord(c):02x}" for c in s) + '"'
    else:
        # String.fromCharCode
        return "String.fromCharCode(" + ",".join(str(ord(c)) for c in s) + ")"

def obfuscate_int(val: int) -> str:
    """
    Randomizes integer representations.
    """
    choice = random.choice([1, 2, 3])
    if choice == 1:
        return f"0x{val:x}"
    elif choice == 2:
        offset = random.randint(1, 20)
        return f"({val + offset} - {offset})"
    else:
        if val == 256:
            return "(1 << 8)"
        elif val == 255:
            return "((1 << 8) - 1)"
        elif val == 0:
            return "((1 << 1) - 2)"
        elif val == 1:
            return "((1 << 1) - 1)"
        else:
            return str(val)

def obfuscate_js_with_loader(plain_js: str) -> str:
    """
    Wraps plain JavaScript code in a dynamic, randomized decryption loader loop.
    """
    shift = random.randint(20, 45) # Shift is at least 20
    
    # Encrypt the characters
    encrypted_chars = [ord(c) + shift for c in plain_js]
    
    loader_names = ["encArr", "shftVal", "decStr", "idxVar", "runner"]
    l_idents = generate_identifiers(loader_names)
    
    # Polymorphic array display format (decimal vs hex representation)
    arr_choice = random.choice([1, 2])
    if arr_choice == 1:
        arr_str = "[" + ",".join(str(x) for x in encrypted_chars) + "]"
    else:
        arr_str = "[" + ",".join(f"0x{x:x}" for x in encrypted_chars) + "]"
        
    loader = f"""(function(){{
    {make_dead_code()}
    const {l_idents['encArr']} = {arr_str};
    const {l_idents['shftVal']} = {shift} - 15;
    let {l_idents['decStr']} = "";
    {make_dead_code()}
    for (let {l_idents['idxVar']} = 0; {l_idents['idxVar']} < {l_idents['encArr']}.length; {l_idents['idxVar']}++) {{
        {l_idents['decStr']} += String.fromCharCode({l_idents['encArr']}[{l_idents['idxVar']}] - {l_idents['shftVal']} - 15);
    }}
    const {l_idents['runner']} = new Function({l_idents['decStr']});
    {l_idents['runner']}();
}})();"""
    return loader

def generate_polymorphic_js(key: bytes, base_iv: bytes) -> str:
    """
    Performs full AST substitution, injects dead code, shuffles functions, and obfuscates code.
    """
    names = [
        "KEY_BYTES_FUNC", "BASE_IV_FUNC", "GET_CHUNK_IV_FUNC", "IMPORT_KEY_FUNC", "DECRYPT_CHUNK_FUNC",
        "MESSAGE_HANDLER_FUNC", "PARAM_E", "VAR_INDEX", "VAR_DATA", "VAR_RAW_KEY", "VAR_KEY",
        "VAR_IV_INST", "VAR_DECRYPTED", "VAR_ERR", "PARAM_BASE_IV", "PARAM_INDEX", "VAR_IV", "VAR_CARRY",
        "VAR_I", "VAR_VAL", "PARAM_RAW_KEY_IN", "PARAM_KEY_IN", "PARAM_IV_IN", "PARAM_CIPHERTEXT_IN"
    ]
    
    idents = generate_identifiers(names)
    
    # Key and IV literals as bytes
    key_lit = "[" + ",".join(str(b) for b in key) + "]"
    iv_lit = "[" + ",".join(str(b) for b in base_iv) + "]"
    
    # Obfuscated strings and integers
    str_raw = obfuscate_str("raw")
    str_aes_gcm = obfuscate_str("AES-GCM")
    str_decrypt = obfuscate_str("decrypt")
    
    num_zero = obfuscate_int(0)
    num_one = obfuscate_int(1)
    num_255 = obfuscate_int(255)
    num_256 = obfuscate_int(256)
    
    blocks = []
    
    # Block 1: self.onmessage event binding
    blocks.append(f"self.onmessage = {idents['MESSAGE_HANDLER_FUNC']};")
    
    # Block 2: Key getter
    blocks.append(f"""function {idents['KEY_BYTES_FUNC']}() {{
    {make_dead_code()}
    return {key_lit};
}}""")
    
    # Block 3: IV getter
    blocks.append(f"""function {idents['BASE_IV_FUNC']}() {{
    {make_dead_code()}
    return {iv_lit};
}}""")
    
    # Block 4: IV incrementer per chunk
    blocks.append(f"""function {idents['GET_CHUNK_IV_FUNC']}({idents['PARAM_BASE_IV']}, {idents['PARAM_INDEX']}) {{
    const {idents['VAR_IV']} = new Uint8Array({idents['PARAM_BASE_IV']});
    let {idents['VAR_CARRY']} = {idents['PARAM_INDEX']};
    {make_dead_code()}
    for (let {idents['VAR_I']} = {idents['VAR_IV']}.length - {num_one}; {idents['VAR_I']} >= {num_zero}; {idents['VAR_I']}--) {{
        if ({idents['VAR_CARRY']} === {num_zero}) break;
        const {idents['VAR_VAL']} = {idents['VAR_IV']}[{idents['VAR_I']}] + {idents['VAR_CARRY']};
        {idents['VAR_IV']}[{idents['VAR_I']}] = {idents['VAR_VAL']} & {num_255};
        {idents['VAR_CARRY']} = Math.floor({idents['VAR_VAL']} / {num_256});
    }}
    {make_dead_code()}
    return {idents['VAR_IV']};
}}""")
    
    # Block 5: Key Importer
    blocks.append(f"""async function {idents['IMPORT_KEY_FUNC']}({idents['PARAM_RAW_KEY_IN']}) {{
    {make_dead_code()}
    return crypto.subtle.importKey(
        {str_raw},
        {idents['PARAM_RAW_KEY_IN']},
        {{ name: {str_aes_gcm} }},
        false,
        [{str_decrypt}]
    );
}}""")
    
    # Block 6: Decryption implementation
    blocks.append(f"""async function {idents['DECRYPT_CHUNK_FUNC']}({idents['PARAM_KEY_IN']}, {idents['PARAM_IV_IN']}, {idents['PARAM_CIPHERTEXT_IN']}) {{
    {make_dead_code()}
    return crypto.subtle.decrypt(
        {{ name: {str_aes_gcm}, iv: {idents['PARAM_IV_IN']} }},
        {idents['PARAM_KEY_IN']},
        {idents['PARAM_CIPHERTEXT_IN']}
    );
}}""")
    
    # Block 7: Web Worker orchestrator
    blocks.append(f"""async function {idents['MESSAGE_HANDLER_FUNC']}({idents['PARAM_E']}) {{
    const {{ index: {idents['VAR_INDEX']}, data: {idents['VAR_DATA']} }} = {idents['PARAM_E']}.data;
    try {{
        {make_dead_code()}
        const {idents['VAR_RAW_KEY']} = new Uint8Array({idents['KEY_BYTES_FUNC']}());
        {make_dead_code()}
        const {idents['VAR_KEY']} = await {idents['IMPORT_KEY_FUNC']}({idents['VAR_RAW_KEY']});
        const {idents['VAR_IV_INST']} = {idents['GET_CHUNK_IV_FUNC']}({idents['BASE_IV_FUNC']}(), {idents['VAR_INDEX']});
        {make_dead_code()}
        const {idents['VAR_DECRYPTED']} = await {idents['DECRYPT_CHUNK_FUNC']}({idents['VAR_KEY']}, {idents['VAR_IV_INST']}, {idents['VAR_DATA']});
        self.postMessage({{ success: true, index: {idents['VAR_INDEX']}, data: {idents['VAR_DECRYPTED']} }}, [{idents['VAR_DECRYPTED']}]);
    }} catch ({idents['VAR_ERR']}) {{
        self.postMessage({{ success: false, index: {idents['VAR_INDEX']}, error: {idents['VAR_ERR']}.toString() }});
    }}
}}""")
    
    # Inject randomly generated unused global dead functions
    for _ in range(random.randint(2, 4)):
        blocks.append(make_dead_function())
        
    # Shuffle all blocks (functions are hoisted, making arrangement order irrelevant)
    random.shuffle(blocks)
    
    # Assemble plain script
    plain_js = "\n\n".join(blocks)
    
    # Wrap in polymorphic loader
    return obfuscate_js_with_loader(plain_js)

def derive_chunk_iv(base_iv: bytes, index: int) -> bytes:
    """
    Derives unique GCM IV for chunk i by adding index to base IV (big-endian).
    """
    if index > 0xFFFFFFFF:
        raise ValueError("Chunk index exceeds IV derivation limit.")
    base_int = int.from_bytes(base_iv, byteorder='big')
    derived_int = base_int + index
    return derived_int.to_bytes(12, byteorder='big')

def main():
    if len(sys.argv) < 2:
        print("Usage: python encryptor.py <video_file_path> [output_directory]")
        sys.exit(1)
        
    input_path = sys.argv[1]
    if not os.path.exists(input_path):
        print(f"Error: Input file '{input_path}' does not exist.")
        sys.exit(1)
        
    # Optional output directory
    output_dir = sys.argv[2] if len(sys.argv) > 2 else "."
    os.makedirs(output_dir, exist_ok=True)
    
    # Verify file size limit (200MB) and prevent IV overflow
    file_size = os.path.getsize(input_path)
    total_chunks = (file_size + CHUNK_SIZE - 1) // CHUNK_SIZE
    if total_chunks > 0xFFFFFFFF:
        raise ValueError("File exceeds maximum allowed chunk count to prevent IV overflow.")

    max_size = 200 * 1024 * 1024  # 200MB
    if file_size > max_size:
        print(f"Warning: File size ({file_size / (1024*1024):.2f}MB) exceeds recommended 200MB limit.")
        
    # Generate cryptographic keys
    key = AESGCM.generate_key(bit_length=256)
    base_iv = os.urandom(12)  # 96-bit base IV
    
    aesgcm = AESGCM(key)
    
    enc_file_path = os.path.join(output_dir, "video.enc")
    dec_file_path = os.path.join(output_dir, "decoder.js")
    
    print(f"Encrypting '{input_path}'...")
    start_time = time.time()
    
    try:
        import mimetypes
        import json
        
        # Guess MIME type
        mime_type, _ = mimetypes.guess_type(input_path)
        if not mime_type:
            mime_type = "video/mp4"
            
        metadata = {
            "name": os.path.basename(input_path),
            "type": mime_type
        }
        metadata_bytes = json.dumps(metadata).encode('utf-8')
        metadata_length = len(metadata_bytes)
        
        with open(input_path, "rb") as in_file, open(enc_file_path, "wb") as out_file:
            # Prepend magic '7POP' (4 bytes) and version 1 (1 byte)
            out_file.write(b"7POP")
            out_file.write(bytes([1]))
            
            # Write metadata header block: [4-byte length] [JSON bytes]
            out_file.write(metadata_length.to_bytes(4, byteorder='big'))
            out_file.write(metadata_bytes)
            
            chunk_index = 0
            while True:
                chunk_data = in_file.read(CHUNK_SIZE)
                if not chunk_data:
                    break
                    
                # Derive unique IV for this chunk
                chunk_iv = derive_chunk_iv(base_iv, chunk_index)
                
                # Encrypt chunk data
                encrypted_chunk = aesgcm.encrypt(chunk_iv, chunk_data, None)
                
                # Format: [4-byte big-endian length] [ciphertext + tag]
                out_file.write(len(encrypted_chunk).to_bytes(4, byteorder='big'))
                out_file.write(encrypted_chunk)
                
                chunk_index += 1
                
        encrypt_duration = time.time() - start_time
        print(f"Encrypted {chunk_index} chunks in {encrypt_duration:.2f} seconds.")
        
        # Generate polymorphic JS
        print("Generating polymorphic decoder.js...")
        polymorphic_js = generate_polymorphic_js(key, base_iv)
        
        with open(dec_file_path, "w", encoding="utf-8") as js_file:
            js_file.write(polymorphic_js)
            
        print("\nEncryption complete!")
        print(f"  Encrypted Video: {enc_file_path} ({os.path.getsize(enc_file_path) / (1024*1024):.2f} MB)")
        print(f"  Decoder JS:      {dec_file_path} ({os.path.getsize(dec_file_path) / 1024:.2f} KB)")
        
    except Exception as e:
        print(f"An error occurred: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
