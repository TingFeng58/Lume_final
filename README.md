# Lumé Dating App - Setup Guide

Welcome to the Lumé Dating App! This guide will help you set up the development environment for the specialized dating application on your Windows machine.

## Project Structure

*   **/API**: .NET 8.0 Web API (Backend)
*   **/client**: Angular 17 Application (Frontend)
*   **/AI**: Python-based AI services (Sentiment Analysis & Face Verification)

## Prerequisites

Before you begin, ensure you have the following installed:

1.  **Node.js**: [Download](https://nodejs.org/) (Project uses Node 18+)
2.  **.NET 8.0 SDK**: [Download](https://dotnet.microsoft.com/download/dotnet/8.0)
3.  **Python 3.12**: [Download](https://www.python.org/downloads/)
4.  **Visual Studio Code**: [Download](https://code.visualstudio.com/) (Recommended)

---

## Step 1: Backend Setup (API)

The backend handles the core logic, database connections, and API endpoints.

1.  **Navigate to the API folder:**
    ```powershell
    cd API
    ```

2.  **Restore dependencies:**
    ```powershell
    dotnet restore
    ```

3.  **Database Configuration:**
    The project uses SQLite (`datingapp.db`). The database is automatically created, migrated, and seeded with test data when you run the application for the first time.
    *   *Note:* Ensure you do not have the `datingapp.db` file locked by another process (like a DB viewer).

4.  **Configuration:**
    Check `appsettings.Development.json` for external service keys (Cloudinary, Google, Spotify). You may need to update these if the hardcoded keys are expired or invalid.

5.  **Run the Backend:**
    ```powershell
    dotnet watch
    ```
    This command starts the API in watch mode, automatically restarting on code changes.
    *   **Port:** The API will typically run on `https://localhost:5001`.

---

## Step 2: AI Services Setup

The AI module runs two separate services: Sentiment Analysis and Face Verification.

1.  **Navigate to the AI folder:**
    Open a **new terminal** window and run:
    ```powershell
    cd AI
    ```

2.  **Create a Virtual Environment (Recommended):**
    ```powershell
    python -m venv venv
    .\venv\Scripts\activate
    ```

3.  **Install Dependencies:**
    ```powershell
    pip install -r requirements.txt
    ```

4.  **Run the Services:**
    You need to run both scripts, ideally in separate terminals so you can see their logs.

    *   **Terminal A (Sentiment Analysis):**
        ```powershell
        python sentimental-analysis.py
        ```
        *   **Port:** Runs on `http://localhost:5002`

    *   **Terminal B (Face Verification):**
        ```powershell
        python face_verification.py
        ```
        *   **Port:** Runs on `http://localhost:5003`

---

## Step 3: Frontend Setup (Client)

The frontend is the user interface built with Angular.

1.  **Navigate to the client folder:**
    Open a **new terminal** window and run:
    ```powershell
    cd client
    ```

2.  **Install Dependencies:**
    ```powershell
    npm install
    ```

3.  **Run the Application:**
    ```powershell
    ng serve
    ```
    *   **Port:** The application will be available at `http://localhost:4200`.

---

## Troubleshooting & Common Issues

*   **SSL/Certificate Errors:**
    If you see SSL errors connecting to the API, trust the .NET development certificate:
    ```powershell
    dotnet dev-certs https --trust
    ```

*   **Database Locked:**
    If you get a "database is locked" error, ensure no other programs (like "DB Browser for SQLite") have the `datingapp.db` file open while the API is running.

*   **Detailed Logs:**
    *   **Backend:** Check the terminal running `dotnet watch`.
    *   **Frontend:** Check the browser console (F12) for Angular errors.
    *   **AI:** Check the respective Python terminals for service logs.

## Quick Start Summary

1.  **Terminal 1 (Backend):** `cd API` -> `dotnet watch`
2.  **Terminal 2 (AI - Face):** `cd AI` -> `python face_verification.py`
3.  **Terminal 3 (AI - Sentiment):** `cd AI` -> `python sentimental-analysis.py`
4.  **Terminal 4 (Frontend):** `cd client` -> `ng serve`
5.  **Open Browser:** Go to `http://localhost:4200`

Enjoy using Lumé!
