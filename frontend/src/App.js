import { useState } from "react";
import { motion } from "framer-motion";
import SinglePlayer from "./components/SinglePlayer";
import Multiplayer from "./components/Multiplayer";
import "./App.css";

function App() {
  const [mode, setMode] = useState("menu");

  return (
    <div className="App">
      {mode === "menu" && (
        <motion.div 
          className="menu"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6 }}
        >
          <motion.h1 
            className="title"
            initial={{ y: -50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.6 }}
          >
            🎮 Tic Tac Toe
          </motion.h1>

          <motion.p 
            className="subtitle"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
          >
            Choose your game mode and start playing!
          </motion.p>

          <div className="menu-buttons">
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setMode("single")}
              className="btn single"
            >
              👤 Single Player
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setMode("multi")}
              className="btn multi"
            >
              🌍 Multiplayer
            </motion.button>
          </div>
        </motion.div>
      )}

      {mode === "single" && <SinglePlayer />}
      {mode === "multi" && <Multiplayer />}
    </div>
  );
}

export default App;
