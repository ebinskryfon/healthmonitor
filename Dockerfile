FROM node:18-alpine

WORKDIR /app

# Copy backend package.json and install dependencies
COPY backend/package*.json ./backend/
RUN cd backend && npm install

# Copy frontend package.json and install dependencies
COPY frontend/package*.json ./frontend/
RUN cd frontend && npm install

# Copy the rest of the application
COPY . .

# Build the frontend
RUN cd frontend && npm run build

# Setup the backend running environment
WORKDIR /app/backend

# Use the port Fly expects
ENV PORT=8080

EXPOSE 8080

CMD ["node", "index.js"]
