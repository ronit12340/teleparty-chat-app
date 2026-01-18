import { useState } from 'react'
import HomePage from './components/HomePage'
import ChatRoom from './components/ChatRoom'

function App() {
  const [roomId, setRoomId] = useState(null)
  const [nickname, setNickname] = useState('')
  const [homePageError, setHomePageError] = useState('')

  const handleLeaveRoom = () => {
    setRoomId(null)
    setNickname('')
    setHomePageError('')
  }

  const handleRoomError = (errorMessage) => {
    setRoomId(null)
    setHomePageError(errorMessage)
  }

  return (
    <div className="app">
      {roomId ? (
        <ChatRoom
          roomId={roomId}
          nickname={nickname}
          onLeave={handleLeaveRoom}
          onRoomError={handleRoomError}
        />
      ) : (
        <HomePage
          onJoinRoom={(id, name) => {
            setHomePageError('')
            setRoomId(id)
            setNickname(name)
          }}
          error={homePageError}
        />
      )}
    </div>
  )
}

export default App
