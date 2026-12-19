FROM python:3.13-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py ./
USER 10001
CMD ["python","-m","uvicorn","main:app","--host","0.0.0.0","--port","8500"]
LABEL org.opencontainers.image.source=https://github.com/lakshya85664/ClientSphere
