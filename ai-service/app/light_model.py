"""The same embedding model as embeddings.py, loaded in a way that fits a free host with 512 MB of memory.

fastembed needs about 750 MB: the tokenizer alone takes 280 MB, and the model's weights are copied while loading.
Here (about 150 MB):
  - the words are split by SentencePiece, the library the model was made with (5 MB file), and
  - the weights sit in their own file (see prepare_model.py), which the system reads from disk as needed.
The vectors are the same (checked on 126 texts, English and Bangla: similarity 0.999999), so the two can be mixed.
Used only when the files exist, i.e. in the Docker image.
"""

from __future__ import annotations

from pathlib import Path

MAX_TOKENS = 128
START, END, UNKNOWN = 0, 2, 3  # the model's own numbers for these


def to_model_ids(pieces: list[int]) -> list[int]:
    """SentencePiece numbers -> the model's numbers (shifted by one; 0 means "unknown piece")."""
    return [START, *[p + 1 if p else UNKNOWN for p in pieces][: MAX_TOKENS - 2], END]


class LightModel:
    def __init__(self, folder: Path):
        import onnxruntime as ort
        import sentencepiece

        self.splitter = sentencepiece.SentencePieceProcessor(model_file=str(folder / "sentencepiece.bpe.model"))
        options = ort.SessionOptions()
        options.intra_op_num_threads = 1
        # All four keep onnxruntime from making its own copies of the weights
        options.enable_cpu_mem_arena = False
        options.enable_mem_pattern = False
        options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
        options.add_session_config_entry("session.disable_prepacking", "1")
        self.session = ort.InferenceSession(str(folder / "model.onnx"), options, providers=["CPUExecutionProvider"])

    def embed(self, texts: list[str]):
        import numpy as np

        for text in texts:  # one at a time: slower than in batches, but the memory stays flat
            ids = np.array([to_model_ids(self.splitter.encode(text))], dtype=np.int64)
            inputs = {"input_ids": ids, "attention_mask": np.ones_like(ids), "token_type_ids": np.zeros_like(ids)}
            yield self.session.run(None, inputs)[0][0].mean(axis=0)
