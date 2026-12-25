FROM python:3.12-slim
WORKDIR /app
COPY worker.py runner.py ./
# Mount or copy the Bitsec agent and point BITSEC_AGENT_FILE at it, e.g. /agent/agent.py
ENV PORT=8080
EXPOSE 8080
USER nobody
CMD ["python", "-I", "worker.py"]
