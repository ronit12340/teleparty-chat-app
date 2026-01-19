import { useEffect, useRef, useState } from 'react'
import {
  TelepartyClient,
  SocketMessageTypes,
} from 'teleparty-websocket-lib'
import './ChatRoom.css'

function ChatRoom({ roomId, nickname, onLeave, onRoomError }) {
  const [messages, setMessages] = useState([])
  const [isAnyoneTyping, setIsAnyoneTyping] = useState(false)
  const [usersTyping, setUsersTyping] = useState([])
  const [usersMap, setUsersMap] = useState({})
  const [isConnected, setIsConnected] = useState(false)
  const [connectionError, setConnectionError] = useState('')
  const [messageInput, setMessageInput] = useState('')
  const [isCurrentUserTyping, setIsCurrentUserTyping] = useState(false)
  const [isNewRoom, setIsNewRoom] = useState(roomId === 'NEW_ROOM')
  const [actualRoomId, setActualRoomId] = useState(roomId)
  
  const clientRef = useRef(null)
  const messagesEndRef = useRef(null)
  const typingTimeoutRef = useRef(null)
  const joinAttemptTimeRef = useRef(null)
  const joinTimeoutRef = useRef(null)
  const collectingHistoryRef = useRef(false)
  const historyTimeoutRef = useRef(null)
  
  const nicknameRef = useRef(nickname)
  const isNewRoomRef = useRef(isNewRoom)
  const actualRoomIdRef = useRef(actualRoomId)
  const isConnectedRef = useRef(isConnected)
  const usersMapRef = useRef({})
  const messagesRef = useRef([])
  
  useEffect(() => {
    nicknameRef.current = nickname
    isNewRoomRef.current = isNewRoom
    actualRoomIdRef.current = actualRoomId
    isConnectedRef.current = isConnected
  }, [nickname, isNewRoom, actualRoomId, isConnected])

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  useEffect(() => {
    usersMapRef.current = usersMap
  }, [usersMap])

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
            
            collectingHistoryRef.current = true
            
            try {
              const messageList = await client.joinChatRoom(currentNickname, currentRoomId)
              console.log('Room joined successfully')
              
              if (messageList && messageList.messages && Array.isArray(messageList.messages)) {
                console.log('Loading', messageList.messages.length, 'previous messages from server')
                setMessages(messageList.messages)
                collectingHistoryRef.current = false
              } else {
                console.log('No previous messages returned from joinChatRoom, waiting for MESSAGE_LIST')
                setTimeout(() => {
                  collectingHistoryRef.current = false
                }, 2000)
              }
            } catch (joinError) {
              console.error('Error in joinChatRoom:', joinError)
              throw joinError
            }
            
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
        console.log('=== MESSAGE RECEIVED ===')
        console.log('Type:', message.type)
        console.log('Type value:', SocketMessageTypes.MESSAGE_LIST)
        console.log('Type match:', message.type === SocketMessageTypes.MESSAGE_LIST)
        console.log('Data:', message.data)
        console.log('Full message:', JSON.stringify(message, null, 2))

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

        const messageType = message.type
        
        if (messageType === 'sendMessage' || messageType === SocketMessageTypes.SEND_MESSAGE) {
          const chatMessage = message.data
          
          if (chatMessage.userNickname) {
            if (chatMessage.permId) {
              setUsersMap(prev => {
                const updated = { ...prev, [chatMessage.permId]: chatMessage.userNickname }
                usersMapRef.current = updated
                return updated
              })
            }
            if (chatMessage.userId) {
              setUsersMap(prev => {
                const updated = { ...prev, [chatMessage.userId]: chatMessage.userNickname }
                usersMapRef.current = updated
                return updated
              })
            }
          }
          
          setMessages((prev) => {
            const exists = prev.some(m => m.messageId && chatMessage.messageId && m.messageId === chatMessage.messageId)
            if (exists) return prev
            
            return [...prev, chatMessage]
          })
        } else if (messageType === 'messageList' || messageType === 'MESSAGE_LIST' || messageType === SocketMessageTypes.MESSAGE_LIST) {
          console.log('=== MESSAGE_LIST DETECTED ===')
          collectingHistoryRef.current = false
          if (historyTimeoutRef.current) {
            clearTimeout(historyTimeoutRef.current)
            historyTimeoutRef.current = null
          }
          
          const messageListData = message.data
          let messagesArray = []
          
          if (Array.isArray(messageListData)) {
            messagesArray = messageListData
          } else if (messageListData && messageListData.messages && Array.isArray(messageListData.messages)) {
            messagesArray = messageListData.messages
          }
          
          console.log('Loading', messagesArray.length, 'previous messages from server via MESSAGE_LIST')
          if (messagesArray.length > 0) {
            setMessages(messagesArray)
          } else {
            setMessages([])
          }
        } else if (messageType === 'setTypingPresence' || messageType === SocketMessageTypes.SET_TYPING_PRESENCE) {
          const typingData = message.data
          setIsAnyoneTyping(typingData.anyoneTyping || false)
          
          if (typingData.anyoneTyping && typingData.usersTyping && Array.isArray(typingData.usersTyping) && typingData.usersTyping.length > 0) {
            const currentMap = usersMapRef.current
            const currentMessages = messagesRef.current
            const currentNickname = nicknameRef.current
            
            const typingNames = typingData.usersTyping.map(identifier => {
              if (currentMap[identifier]) {
                return currentMap[identifier]
              }
              const messageUser = currentMessages.find(m => 
                m.permId === identifier || 
                m.userId === identifier ||
                m.socketConnectionId === identifier
              )
              if (messageUser?.userNickname) {
                return messageUser.userNickname
              }
              return null
            }).filter(name => name && name !== currentNickname && name !== nickname)
            
            if (typingNames.length > 0) {
              setUsersTyping(typingNames)
            } else {
              setUsersTyping([])
            }
          } else {
            setUsersTyping([])
          }
        } else if (messageType === 'userList') {
          const userList = Array.isArray(message.data) ? message.data : []
          const newUsersMap = {}
          userList.forEach(user => {
            if (user.userSettings?.userNickname) {
              if (user.permId) {
                newUsersMap[user.permId] = user.userSettings.userNickname
              }
              if (user.socketConnectionId) {
                newUsersMap[user.socketConnectionId] = user.userSettings.userNickname
              }
            }
          })
          setUsersMap(prev => {
            const updated = { ...prev, ...newUsersMap }
            usersMapRef.current = updated
            return updated
          })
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

    setIsCurrentUserTyping(true)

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

    setIsCurrentUserTyping(false)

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
              <div className="message-body">
                {(() => {
                  if (message.isSystemMessage && message.body) {
                    const bodyLower = message.body.toLowerCase()
                    const userName = message.userNickname || 
                                       (message.permId && usersMap[message.permId]) ||
                                       (message.userId && usersMap[message.userId]) ||
                                       'Someone'
                    
                    if (bodyLower.includes('left') || bodyLower.includes('left the party')) {
                      return `${userName} left`
                    } else if (bodyLower.includes('created the party')) {
                      return `${userName} created the party 🎉`
                    } else if (bodyLower.includes('joined the party')) {
                      return `${userName} joined the party 🎉`
                    }
                  }
                  return message.body
                })()}
              </div>
            </div>
          )
        })}

        {isAnyoneTyping && !isCurrentUserTyping && usersTyping.length > 0 && (
          <div className="typing-indicator">
            <span>
              {usersTyping.length === 1 
                ? `${usersTyping[0]} is typing...`
                : `${usersTyping.join(', ')} are typing...`
              }
            </span>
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
