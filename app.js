const express = require('express')
const path = require('path')
const {open} = require('sqlite')
const sqlite3 = require('sqlite3')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const app = express()
app.use(express.json())
module.exports = app

let db = null
let dbPath = path.join(__dirname, 'twitterClone.db')
const intializeDBANDServer = async (request, response) => {
  try {
    db = await open({
      filename: dbPath,
      driver: sqlite3.Database,
    })
    app.listen(3000, async (request, response) => {
      console.log('Server Running At http://localhost:3000')
    })
  } catch (e) {
    console.log(`DB ERROR ${e.message}`)
  }
}
intializeDBANDServer()

app.post('/register/', async (request, response) => {
  const {username, password, name, gender} = request.body
  const hashedPassword = await bcrypt.hash(password, 10)
  const selectUserQuery = `SELECT * FROM user WHERE username='${username}';`
  const dbUser = await db.get(selectUserQuery)
  if (dbUser == undefined) {
    const createUserQuery = `
        INSERT INTO user(username,password,name,gender)
        VALUES('${username}','${hashedPassword}','${name}','${gender}');`

    if (password.length < 6) {
      response.status(400)
      response.send('Password is too short')
    } else {
      const newUserDetails = await db.run(createUserQuery)
      response.send('User created successfully')
    }
  } else {
    response.status(400)
    response.send('User already exists')
  }
})

//login
app.post('/login/', async (request, response) => {
  const {username, password} = request.body
  const selectUserQuery = `
  SELECT * FROM user WHERE username='${username}'`
  const dbUser = await db.get(selectUserQuery)
  if (dbUser === undefined) {
    response.status(400)
    response.send('Invalid user')
  } else {
    const isPasswordMatched = await bcrypt.compare(password, dbUser.password)
    if (isPasswordMatched === true) {
      const payload = {username: username}
      const jwtToken = jwt.sign(payload, 'MY_SECRET_TOKEN')
      response.send({jwtToken})
    } else {
      response.status(400)
      response.send('Invalid password')
    }
  }
})
//Authenticate Token
const AuthenticateToken = async (request, response, next) => {
  const {tweet} = request.body
  const {tweetId} = request.params
  let jwtToken
  const authHeader = request.headers['authorization']
  if (authHeader !== undefined) {
    jwtToken = authHeader.split(' ')[1]
    if (jwtToken === undefined) {
      response.status(401)
      response.send('Invalid JWT Token')
    } else {
      jwt.verify(jwtToken, 'MY_SECRET_TOKEN', async (error, payload) => {
        if (error) {
          response.status(401)
          response.send('Invalid JWT Token')
        } else {
          request.payload = payload
          request.tweetId = tweetId
          request.tweet = tweet
          request.username = payload.username
          next()
        }
      })
    }
  }
}
const isUserFollowing = async (request, response, next) => {
  const {tweetId} = request.params
  const {username} = request.headers
  const getUserQuery = `
  SELECT * FROM user WHERE username='${username}'`
  const dbUser = await db.get(getUserQuery)
  const followingQuery = `
  SELECT following_user_id
  FROM follower WHERE follower_user_id=${userId};`
  const userFollowingData = await db.all(followingQuery)
  const tweetUserIdQuery = `
  SELECT * FROM tweet WHERE tweet_id=${tweetId};`
  const tweetData = await db.get(tweetUserIdQuery)
  const tweetUserId = tweetData['user_id']

  let isTweetUserIdInFolloingIds = false
  userFollowingData.forEach(each => {
    if (each['following_user_id'] === tweetUserId) {
      isTweetUserIdInFolloingIds = true
    }
  })
  if (isTweetUserIdInFolloingIds) {
    next()
  } else {
    response.status(401).send('Invalid Request')
  }
}
//API 3
app.get('/user/tweets/feed/', AuthenticateToken, async (request, response) => {
  const {payload} = request
  const {username} = payload
  const getUserQuery = `
  SELECT * FROM user WHERE username='${username}'`
  const dbUser = await db.get(getUserQuery)
  console.log(dbUser)
  const userId = dbUser['user_id']
  const getTweetsFeedQuery = `
  SELECT username,tweet,date_time AS dateTime
  FROM
  follower INNER JOIN tweet ON follower.following_user_id=tweet.user_id 
  NATURAL JOIN user 
  WHERE follower.follower_user_id=${userId}
  ORDER BY date_time DESC
  LIMIT 4 ;`
  const tweetFeedArray = await db.all(getTweetsFeedQuery)
  response.send(tweetFeedArray)
})
//API 4
app.get('/user/following/', AuthenticateToken, async (request, response) => {
  const {payload} = request
  const {username} = payload
  const getUserQuery = `SELECT * FROM user WHERE username='${username}'`
  const dbUser = await db.get(getUserQuery)
  console.log(dbUser)
  const userId = dbUser['user_id']
  const getUseFollowing = `
  SELECT name FROM follower INNER JOIN user on follower.following_user_id=user.user_id
  WHERE follower_user_id=${userId}`
  const userFollowing = await db.all(getUseFollowing)
  response.send(userFollowing)
})
//API 5
app.get('/user/followers/', AuthenticateToken, async (request, response) => {
  const {payload} = request
  const {username} = payload
  const getUserQuery = `SELECT * FROM user WHERE username='${username}'`
  const dbUser = await db.get(getUserQuery)
  console.log(dbUser)
  const userId = dbUser['user_id']
  const getUseFollowing = `
  SELECT name FROM follower INNER JOIN user on follower.follower_user_id=user.user_id
  WHERE following_user_id=${userId}`
  const userFollowing = await db.all(getUseFollowing)
  response.send(userFollowing)
})
//API 6
app.get('/tweets/:tweetId/', AuthenticateToken, async (request, response) => {
  const {tweetId} = request.params
  const tweetQuery = `
  SELECT tweet ,COUNT() AS replies,date_time As dateTime FROM tweet INNER JOIN reply
  ON tweet.tweet_id=reply.tweet_id
  WHERE tweet.tweet_id=${tweetId}`
  const data = await db.get(tweetQuery)
  const likesQuery = `
  SELECT COUNT() AS likes FROM like
  WHERE tweet_id=${tweetId}`
  const {likes} = await db.get(likesQuery)
  data.likes = likes
  response.send(data)
})
//API 7
app.get(
  '/tweets/:tweetId/likes/',
  AuthenticateToken,
  async (request, response) => {
    const {tweetId} = request.params
    const likeQuery = `
  SELECT username FROM user INNER JOIN like
  WHERE tweet_id=${tweetId}`
    const data = await db.all(likeQuery)
    const usernameArray = data.map(each => each.username)
    response.send({likes: usernameArray})
  },
)
//API 8
app.get(
  '/tweets/:tweetId/replies/',
  AuthenticateToken,
  async (request, response) => {
    const {tweetId} = request.params
    const replyQuery = `
  SELECT name,reply FROM user INNER JOIN reply
  WHERE tweet_id=${tweetId}`
    const data = await db.all(replyQuery)
    response.send({replies: data})
  },
)
//API 9
app.get('/user/tweets/', AuthenticateToken, async (request, response) => {
  const {payload} = request
  const {username} = payload
  const getUserQuery = `SELECT * FROM user WHERE username='${username}'`
  const dbUser = await db.get(getUserQuery)
  const userId = dbUser['user_id']
  console.log(dbUser)
  const userTweetes = `SELECT tweet ,COUNT() AS likes,date_time As dateTime FROM tweet INNER JOIN like
  ON tweet.tweet_id=like.tweet_id 
  WHERE tweet.user_id=${userId}
  GROUP BY tweet.tweet_id;`
  const likesdata = await db.all(userTweetes)
  const repliesQuery = `SELECT tweet ,COUNT() AS replies FROM tweet INNER JOIN reply
  ON tweet.tweet_id=reply.tweet_id 
  WHERE tweet.user_id=${userId}
  GROUP BY tweet.tweet_id;`
  const repliesdata = await db.all(repliesQuery)
  likesdata.forEach(each => {
    for (let data of repliesdata) {
      if (each.tweet === data.tweet) {
        each.replies = data.replies
        break
      }
    }
  })

  response.send(likesdata)
})
//Api 10
app.post('/user/tweets/', AuthenticateToken, async (request, response) => {
  const {tweet} = request.body
  const {payload} = request
  const {username} = payload
  const getUserQuery = `SELECT * FROM user WHERE username='${username}'`
  const dbUser = await db.get(getUserQuery)
  const userId = dbUser['user_id']
  console.log(dbUser)
  const postATweet = `
  INSERT INTO tweet(tweet,user_id)
  VALUES('${tweet}',
  ${userId})`
  await db.run(postATweet)
  response.send('Created a Tweet')
})
//API 11
app.delete(
  '/tweets/:tweetId/',
  AuthenticateToken,
  async (request, response) => {
    const {tweetId} = request.params
    const {payload} = request
    const {username} = payload
    const getUserQuery = `SELECT * FROM user WHERE username='${username}'`
    const dbUser = await db.get(getUserQuery)
    const userId = dbUser['user_id']
    console.log(dbUser)
    const userTweetsDelete = `
    SELECT tweet_id,user_id FROM tweet WHERE user_id=${userId}`
    const userDeleteData = await db.all(userTweetsDelete)
    let isTweetUsers = false
    userDeleteData.forEach(each => {
      if (each['tweet_id'] === tweetId) {
        isTweetUsers = true
      }
    })
    if (isTweetUsers) {
      const query = `
      DELETE FROM tweet WHERE tweet_id=${tweetId};`
      await db.run(query)
      response.send('Tweet Removed')
    } else {
      response.status(401).send('Invalid Request')
    }
  },
)
