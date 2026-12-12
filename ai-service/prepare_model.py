"""Runs once while the Docker image is built: downloads the embedding model and puts its weights in a separate file.

    python prepare_model.py <output folder>
"""

import shutil
import sys
from pathlib import Path

import onnx
from huggingface_hub import hf_hub_download

# Fixed versions, so a rebuild can't silently change the vectors
WEIGHTS = ("Qdrant/paraphrase-multilingual-MiniLM-L12-v2-onnx-Q", "model_optimized.onnx", "faf4aa4225822f3bc6376869cb1164e8e3feedd0")
SPLITTER = ("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2", "sentencepiece.bpe.model", "e8f8c211226b894fcb81acc59f3b34ba3efd5f42")

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
repo, name, version = WEIGHTS
onnx.save_model(
    onnx.load(hf_hub_download(repo, name, revision=version)),
    str(out / "model.onnx"),
    save_as_external_data=True,
    all_tensors_to_one_file=True,
    location="model.data",
)
repo, name, version = SPLITTER
shutil.copyfile(hf_hub_download(repo, name, revision=version), out / "sentencepiece.bpe.model")
