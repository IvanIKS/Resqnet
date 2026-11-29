FROM python:3.11-slim
WORKDIR /app
# rasterio/pyproj ship GDAL/PROJ in their wheels but still dlopen a few system
# libs; libexpat1 is the one the slim image omits.
RUN apt-get update && apt-get install -y --no-install-recommends libexpat1 \
    && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
CMD ["python","-m","uvicorn","rapid.app:app","--host","0.0.0.0","--port","8000"]
