from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from singleplayer import router as single_router
from multiplayer import router as multi_router

app = FastAPI()

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # frontend URL in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(single_router, prefix="/sp", tags=["SinglePlayer"])
app.include_router(multi_router, prefix="/mp", tags=["MultiPlayer"])

@app.get("/")
def root():
    return {"message": "Tic Tac Toe Backend Running 🚀"}
