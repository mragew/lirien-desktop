# Investigación TTS para LIRIEN

## MeloTTS
- Repositorio oficial: https://github.com/myshell-ai/MeloTTS
- Licencia del repositorio: MIT.
- Soporta español, inglés, francés, chino, japonés y coreano.
- El README indica inferencia suficientemente rápida en CPU.
- Requiere revisar dependencias nativas (MeCab) y empaquetado Windows antes de integrarlo en LIRIEN.exe.

## Kokoro
- Repositorio: https://github.com/hexgrad/kokoro
- Modelo: https://huggingface.co/hexgrad/Kokoro-82M
- Modelo de 82M parámetros, licencia Apache-2.0.
- Soporta pipeline en español (`lang_code='e'`) según README.
- Requiere comprobar las licencias individuales de las voces/modelos distribuidos.

## sherpa-onnx
- Repositorio: https://github.com/k2-fsa/sherpa-onnx
- Licencia Apache-2.0.
- Soporta TTS local/offline, Windows x64, Node/JavaScript, C++, Python, Rust y Tauri.
- Candidato para runtime local dentro de LIRIEN Desktop.

## Decisión provisional
Probar MeloTTS como alternativa de voz española con licencia MIT y mantener Kokoro + sherpa-onnx como opción principal hasta comparar naturalidad, latencia, tamaño del instalador y facilidad de redistribución.
