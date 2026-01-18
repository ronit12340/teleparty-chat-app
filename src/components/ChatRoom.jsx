import { useEffect, useRef, useState } from 'react'
import {
  TelepartyClient,
  SocketMessageTypes,
} from 'teleparty-websocket-lib'
import './ChatRoom.css'

function ChatRoom({ roomId, nickname, onLeave, onRoomError }) {
  const [messages, setMessages] = useState([])
  const [isAnyoneTyping, setIsAnyoneTyping] = useState(false)
  const [isConnected, setIsConnected] = useState(false)
  const [connectionError, setConnectionError] = useState('')
  const [messageInput, setMessageInput] = useState('')
  const [isNewRoom, setIsNewRoom] = useState(roomId === 'NEW_ROOM')
  const [actualRoomId, setActualRoomId] = useState(roomId)
  
  const clientRef = useRef(null)
  const messagesEndRef = useRef(null)
  const typingTimeoutRef = useRef(null)
  const joinAttemptTimeRef = useRef(null)
  const joinTimeoutRef = useRef(null)
  
  const nicknameRef = useRef(nickname)
  const isNewRoomRef = useRef(isNewRoom)
  const actualRoomIdRef = useRef(actualRoomId)
  const isConnectedRef = useRef(isConnected)
  
  useEffect(() => {
    nicknameRef.current = nickname
    isNewRoomRef.current = isNewRoom
    actualRoomIdRef.current = actualRoomId
    isConnectedRef.current = isConnected
  }, [nickname, isNewRoom, actualRoomId, isConnected])

  const scrollToBottom = () => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  useEffect(() => {
    const eventHandler = {
      onConnectionReady: async () => {
        console.log('Connection ready!')
        console.log('Current state:', {
          isNewRoom: isNewRoomRef.current,
          nickname: nicknameRef.current,
          roomId: actualRoomIdRef.current
        })
        
        setIsConnected(true)
        isConnectedRef.current = true
        setConnectionError('')

        try {
          const client = clientRef.current
          if (!client) {
            console.error('Client is null!')
            setConnectionError('Client not initialized. Please try again.')
            setIsConnected(false)
            return
          }

          const currentIsNewRoom = isNewRoomRef.current
          const currentNickname = nicknameRef.current
          const currentRoomId = actualRoomIdRef.current

          console.log('Attempting to:', currentIsNewRoom ? 'create room' : 'join room')
          console.log('With nickname:', currentNickname)
          console.log('With roomId:', currentRoomId)

          if (currentIsNewRoom) {
            console.log('Calling createChatRoom...')
            const newRoomId = await client.createChatRoom(currentNickname)
            console.log('Room created successfully:', newRoomId)
            setActualRoomId(newRoomId)
            setIsNewRoom(false)
            actualRoomIdRef.current = newRoomId
            isNewRoomRef.current = false
          } else {
            console.log('Calling joinChatRoom with roomId:', currentRoomId)
            joinAttemptTimeRef.current = Date.now()
            
            joinTimeoutRef.current = setTimeout(() => {
              if (!isConnectedRef.current && joinAttemptTimeRef.current) {
                const timeSinceAttempt = Date.now() - joinAttemptTimeRef.current
                if (timeSinceAttempt < 5000) {
                  console.error('Connection closed quickly after join attempt - room likely does not exist')
                  const errorMessage = `Room ID "${currentRoomId}" does not exist. Please check the Room ID and try again.`
                  if (onRoomError) {
                    onRoomError(errorMessage)
                  }
                }
              }
            }, 3000)
            
            await client.joinChatRoom(currentNickname, currentRoomId)
            console.log('Room joined successfully')
            
            if (joinTimeoutRef.current) {
              clearTimeout(joinTimeoutRef.current)
              joinTimeoutRef.current = null
            }
            joinAttemptTimeRef.current = null
          }
        } catch (error) {
          console.error('Error creating/joining room:', error)
          console.error('Error details:', {
            message: error.message,
            stack: error.stack,
            name: error.name
          })
          
          let errorMessage = 'Failed to create/join room. Please try again.'
          
          if (currentIsNewRoom) {
            errorMessage = 'Failed to create room. Please check your connection and try again.'
          } else {
            const errorMsg = (error.message || error.toString() || '').toLowerCase()
            const errorString = JSON.stringify(error).toLowerCase()
            
            if (joinTimeoutRef.current) {
              clearTimeout(joinTimeoutRef.current)
              joinTimeoutRef.current = null
            }
            
            if (errorMsg.includes('not found') || 
                errorMsg.includes('does not exist') || 
                errorMsg.includes('invalid room') || 
                errorMsg.includes('room not found') ||
                (errorMsg.includes('room id') && errorMsg.includes('not found')) ||
                errorString.includes('room not found') ||
                errorString.includes('does not exist') ||
                errorMsg.includes('404') ||
                errorMsg.includes('room') && errorMsg.includes('invalid')) {
              errorMessage = `Room ID "${currentRoomId}" does not exist. Please check the Room ID and try again.`
              console.error('Room not found - redirecting to home page')
              if (onRoomError) {
                setTimeout(() => {
                  onRoomError(errorMessage)
                }, 100)
                return
              }
            } else if (errorMsg.includes('connection') || errorMsg.includes('network')) {
              errorMessage = 'Connection error. Please check your internet connection and try again.'
            } else {
              errorMessage = `Failed to join room "${currentRoomId}". ${error.message || 'Please try again.'}`
            }
          }
          
          setConnectionError(errorMessage)
          setIsConnected(false)
          isConnectedRef.current = false
        }
      },

      onMessage: (message) => {
        console.log('Received message:', message)

        if (message.type && message.data) {
          const messageData = message.data
          const errorText = typeof messageData === 'string' ? messageData : messageData.message || messageData.error || ''
          const errorLower = errorText.toLowerCase()
          
          if (errorLower.includes('room not found') || 
              errorLower.includes('room does not exist') || 
              errorLower.includes('invalid room') ||
              errorLower.includes('room id') && errorLower.includes('not found')) {
            const currentRoomId = actualRoomIdRef.current
            const errorMessage = `Room ID "${currentRoomId}" does not exist. Please check the Room ID and try again.`
            console.error('Room not found error from server:', errorText)
            if (onRoomError) {
              onRoomError(errorMessage)
              return
            }
          }
        }

        if (message.type === SocketMessageTypes.SEND_MESSAGE) {
          const chatMessage = message.data
          setMessages((prev) => [...prev, chatMessage])
        } else if (message.type === SocketMessageTypes.MESSAGE_LIST) {
          const messageList = message.data
          setMessages(messageList.messages || [])
        } else if (message.type === SocketMessageTypes.SET_TYPING_PRESENCE) {
          const typingData = message.data
          setIsAnyoneTyping(typingData.anyoneTyping || false)
        }
      },

      onClose: () => {
        console.log('Connection closed')
        console.log('Was connected:', isConnectedRef.current)
        console.log('Is new room:', isNewRoomRef.current)
        
        const wasConnected = isConnectedRef.current
        const isNewRoom = isNewRoomRef.current
        const currentRoomId = actualRoomIdRef.current
        
        setIsConnected(false)
        isConnectedRef.current = false
        
        if (!wasConnected && !isNewRoom && currentRoomId && currentRoomId !== 'NEW_ROOM') {
          console.error('Connection closed immediately after trying to join room - room likely does not exist')
          const errorMessage = `Room ID "${currentRoomId}" does not exist. Please check the Room ID and try again.`
          if (onRoomError) {
            onRoomError(errorMessage)
            return
          }
        }
        
        if (wasConnected) {
          setConnectionError('Connection lost. Please reload the page.')
        } else {
          console.error('Connection closed before room could be created/joined')
          if (!connectionError && !onRoomError) {
            setConnectionError('Could not establish connection. Please check your internet and try again.')
          }
        }
      },
    }

    const client = new TelepartyClient(eventHandler)
    clientRef.current = client

    return () => {
      if (clientRef.current) {
        clientRef.current = null
      }
      if (joinTimeoutRef.current) {
        clearTimeout(joinTimeoutRef.current)
        joinTimeoutRef.current = null
      }
      joinAttemptTimeRef.current = null
    }
  }, [])

  const handleSendMessage = () => {
    if (!messageInput.trim() || !clientRef.current || !isConnected) {
      return
    }

    try {
      clientRef.current.sendMessage(SocketMessageTypes.SEND_MESSAGE, {
        body: messageInput.trim(),
      })

      setMessageInput('')
      handleStopTyping()
    } catch (error) {
      console.error('Error sending message:', error)
      setConnectionError('Failed to send message. Please try again.')
    }
  }

  const handleTyping = () => {
    if (!clientRef.current || !isConnected) return

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current)
    }

    try {
      clientRef.current.sendMessage(SocketMessageTypes.SET_TYPING_PRESENCE, {
        typing: true,
      })
    } catch (error) {
      console.error('Error sending typing status:', error)
    }

    typingTimeoutRef.current = setTimeout(() => {
      handleStopTyping()
    }, 2000)
  }

  const handleStopTyping = () => {
    if (!clientRef.current || !isConnected) return

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current)
      typingTimeoutRef.current = null
    }

    try {
      clientRef.current.sendMessage(SocketMessageTypes.SET_TYPING_PRESENCE, {
        typing: false,
      })
    } catch (error) {
      console.error('Error stopping typing status:', error)
    }
  }

  const formatTime = (timestamp) => {
    const date = new Date(timestamp)
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div className="chat-room">
      <div className="chat-header">
        <div className="header-info">
          <h2>Chat Room</h2>
          <p className="room-id">Room ID: {actualRoomId}</p>
          {isConnected ? (
            <span className="status-indicator connected">Connected</span>
          ) : (
            <span className="status-indicator disconnected">Connecting...</span>
          )}
        </div>
        <button className="btn-leave" onClick={onLeave}>
          Leave Room
        </button>
      </div>

      {connectionError && (
        <div className="error-banner">{connectionError}</div>
      )}

      <div className="messages-container">
        {messages.length === 0 && isConnected && (
          <div className="empty-state">
            <p>No messages yet. Start the conversation!</p>
          </div>
        )}

        {messages.map((message, index) => {
          const isOwnMessage = !message.isSystemMessage && 
            message.userNickname && 
            message.userNickname.trim().toLowerCase() === nickname.trim().toLowerCase()
          
          return (
            <div
              key={`${message.permId}-${message.timestamp}-${index}`}
              className={`message ${message.isSystemMessage ? 'system' : ''} ${isOwnMessage ? 'own-message' : ''}`}
            >
              {!message.isSystemMessage && !isOwnMessage && (
                <div className="message-header">
                  <div className="avatar-container">
                    {message.userIcon ? (
                      <img
                        src={message.userIcon}
                        alt={message.userNickname || 'User'}
                        className="message-avatar"
                        onError={(e) => {
                          e.target.style.display = 'none'
                          const initialEl = e.target.nextElementSibling
                          if (initialEl) {
                            initialEl.style.display = 'flex'
                          }
                        }}
                      />
                    ) : null}
                    <div 
                      className="message-avatar-initial"
                      style={{ 
                        display: message.userIcon ? 'none' : 'flex' 
                      }}
                    >
                      {(message.userNickname || 'A').charAt(0).toUpperCase()}
                    </div>
                  </div>
                  <span className="message-nickname">
                    {message.userNickname || 'Anonymous'}
                  </span>
                  <span className="message-time">
                    {formatTime(message.timestamp)}
                  </span>
                </div>
              )}
              {!message.isSystemMessage && isOwnMessage && (
                <div className="message-header own-message-header">
                  <span className="message-time">
                    {formatTime(message.timestamp)}
                  </span>
                </div>
              )}
              <div className="message-body">{message.body}</div>
            </div>
          )
        })}

        {isAnyoneTyping && (
          <div className="typing-indicator">
            <span>Someone is typing...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className="chat-input-container">
        <input
          type="text"
          className="chat-input"
          placeholder={
            isConnected
              ? 'Type a message...'
              : 'Connecting...'
          }
          value={messageInput}
          onChange={(e) => {
            setMessageInput(e.target.value)
            handleTyping()
          }}
          onKeyPress={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleSendMessage()
            }
          }}
          disabled={!isConnected}
        />
        <button
          className="btn-send"
          onClick={handleSendMessage}
          disabled={!isConnected || !messageInput.trim()}
        >
          Send
        </button>
      </div>
    </div>
  )
}

export default ChatRoom
