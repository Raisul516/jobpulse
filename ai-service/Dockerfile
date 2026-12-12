# JobPulse AI service, for Render (free: 512 MB memory) or any other Docker host.

# Step 1: get the embedding model. The big tools needed for that stay out of the final image.
FROM python:3.12-slim AS model
RUN pip install --no-cache-dir onnx==1.23.2 huggingface_hub==1.33.0
COPY prepare_model.py .
RUN python prepare_model.py /model

# Step 2: the service itself
FROM python:3.12-slim
RUN useradd -m -u 1000 user
USER user
ENV PATH="/home/user/.local/bin:$PATH" PYTHONUNBUFFERED=1
WORKDIR /home/user/app

COPY --chown=user requirements-deploy.txt .
RUN pip install --no-cache-dir --user -r requirements-deploy.txt
COPY --from=model --chown=user /model ./model
COPY --chown=user app ./app
# Fails the build if the model doesn't load
RUN python -c "from app.embeddings import embed; assert len(embed(['warm up'])[0]) == 384"

EXPOSE 7860
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
