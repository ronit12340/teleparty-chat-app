import { useState, useEffect, useRef } from 'react'
import { TelepartyClient, SocketMessageTypes } from 'teleparty-websocket-lib'
import './HomePage.css'

function HomePage({ onJoinRoom, error: externalError }) {
  const [nickname, setNickname] = useState('')
  const [roomId, setRoomId] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [isJoining, setIsJoining] = useState(false)
  const [error, setError] = useState('')
  const validationClientRef = useRef(null)

  useEffect(() => {
    if (externalError) {
      setError(externalError)
    }
  }, [externalError])

  const handleCreateRoom = async () => {
    if (!nickname.trim()) {
      setError('Please enter a nickname')
      return
    }

    setIsCreating(true)
    setError('')

    try {
      onJoinRoom('NEW_ROOM', nickname.trim())
    } catch (err) {
      setError('Failed to create room. Please try again.')
      setIsCreating(false)
    }
  }

  const handleJoinRoom = async () => {
    if (!nickname.trim()) {
      setError('Please enter a nickname')
      return
    }

    if (!roomId.trim()) {
      setError('Please enter a room ID')
      return
    }

    setError('')
    setIsJoining(true)

    try {
      const roomExists = await validateRoomExists(roomId.trim(), nickname.trim())
      
      if (roomExists) {
        onJoinRoom(roomId.trim(), nickname.trim())
      } else {
        setError(`Room ID "${roomId.trim()}" does not exist. Please check the Room ID and try again.`)
        setIsJoining(false)
      }
    } catch (err) {
      console.error('Error validating room:', err)
      setError(`Room ID "${roomId.trim()}" does not exist. Please check the Room ID and try again.`)
      setIsJoining(false)
    }
  }

  const validateRoomExists = (roomIdToValidate, nicknameToUse) => {
    return new Promise((resolve, reject) => {
      let resolved = false
      const timeout = setTimeout(() => {
        if (!resolved) {
          resolved = true
          cleanup()
          reject(new Error('Validation timeout'))
        }
      }, 5000) // 5 second timeout

      const cleanup = () => {
        if (validationClientRef.current) {
          validationClientRef.current = null
        }
        clearTimeout(timeout)
      }

      const eventHandler = {
        onConnectionReady: async () => {
          try {
            const client = validationClientRef.current
            if (!client) {
              if (!resolved) {
                resolved = true
                cleanup()
                reject(new Error('Client not initialized'))
              }
              return
            }

            await client.joinChatRoom(nicknameToUse, roomIdToValidate)
            
            setTimeout(() => {
              if (!resolved) {
                resolved = true
                cleanup()
                resolve(true)
              }
            }, 1000)
          } catch (error) {
            if (!resolved) {
              resolved = true
              cleanup()
              const errorMsg = (error.message || error.toString() || '').toLowerCase()
              if (errorMsg.includes('not found') || 
                  errorMsg.includes('does not exist') || 
                  errorMsg.includes('invalid room') ||
                  errorMsg.includes('room not found')) {
                resolve(false)
              } else {
                reject(error)
              }
            }
          }
        },

        onMessage: (message) => {
          if (message.type && message.data) {
            const messageData = message.data
            const errorText = typeof messageData === 'string' ? messageData : messageData.message || messageData.error || ''
            const errorLower = errorText.toLowerCase()
            
            if (errorLower.includes('room not found') || 
                errorLower.includes('room does not exist') || 
                errorLower.includes('invalid room')) {
              if (!resolved) {
                resolved = true
                cleanup()
                resolve(false) // Room doesn't exist
              }
            }
          }
        },

        onClose: () => {
          if (!resolved) {
            resolved = true
            cleanup()
            resolve(false)
          }
        },
      }

      const client = new TelepartyClient(eventHandler)
      validationClientRef.current = client
    })
  }

  return (
    <div className="home-page">
      <div className="home-container">
        <h1 className="home-title">ChatFlow</h1>
        <p className="home-subtitle">Real-time chat with friends</p>

        <div className="home-form">
          <div className="form-group">
            <label htmlFor="nickname">Nickname *</label>
            <input
              id="nickname"
              type="text"
              placeholder="Enter your nickname"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter' && nickname.trim()) {
                  if (roomId.trim()) {
                    handleJoinRoom()
                  } else {
                    handleCreateRoom()
                  }
                }
              }}
            />
          </div>

          {error && <div className="error-message">{error}</div>}

          <div className="button-group">
            <button
              className="btn btn-primary"
              onClick={handleCreateRoom}
              disabled={isCreating}
            >
              {isCreating ? 'Creating...' : 'Create Room'}
            </button>

            <div className="divider">
              <span>OR</span>
            </div>

            <div className="join-section">
              <input
                type="text"
                placeholder="Enter Room ID"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === 'Enter') {
                    handleJoinRoom()
                  }
                }}
              />
              <button
                className="btn btn-secondary"
                onClick={handleJoinRoom}
                disabled={!roomId.trim() || !nickname.trim() || isJoining}
              >
                {isJoining ? 'Validating...' : 'Join Room'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default HomePage