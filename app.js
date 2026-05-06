import express from "express"
import cors from "cors"
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"
import mysql from "mysql2/promise"
import midtransClient from "midtrans-client"

const app = express()
app.use(cors())
app.use(express.json())

// DB
const db = await mysql.createPool({
  host:"sql207.infinityfree.com",
  user:"if0_38845821",
  password:"5ZMKklZsO5gRO",
  database:"if0_38845821_ai_saas"
})

// MIDTRANS
const snap = new midtransClient.Snap({
  isProduction:false,
  serverKey:"SERVER_KEY_KAMU"
})

// AUTH
function auth(req,res,next){
  const token = req.headers.authorization
  if(!token) return res.sendStatus(401)

  try{
    req.user = jwt.verify(token,"SECRET")
    next()
  }catch{
    res.sendStatus(403)
  }
}

// REGISTER
app.post("/api/register", async (req,res)=>{
  const hash = await bcrypt.hash(req.body.password,10)

  await db.query(
    "INSERT INTO users (email,password) VALUES (?,?)",
    [req.body.email, hash]
  )

  res.json({msg:"ok"})
})

// LOGIN
app.post("/api/login", async (req,res)=>{
  const [rows] = await db.query(
    "SELECT * FROM users WHERE email=?",
    [req.body.email]
  )

  if(!rows.length) return res.sendStatus(401)

  const valid = await bcrypt.compare(req.body.password, rows[0].password)
  if(!valid) return res.sendStatus(401)

  const token = jwt.sign({ id: rows[0].id }, "SECRET")

  res.json({ token, user: rows[0] })
})

// BOT CREATE
app.post("/api/bot/create", auth, async (req,res)=>{
  await db.query(
    "INSERT INTO bots (user_id,name,prompt) VALUES (?,?,?)",
    [req.user.id, req.body.name, req.body.prompt]
  )

  res.json({msg:"bot dibuat"})
})

// LIST BOT
app.get("/api/bot", auth, async (req,res)=>{
  const [rows] = await db.query(
    "SELECT * FROM bots WHERE user_id=?",
    [req.user.id]
  )
  res.json(rows)
})

// UPDATE BOT
app.post("/api/bot/update", async (req,res)=>{
  const { id,name,prompt,auto_reply,delay } = req.body

  await db.query(
    "UPDATE bots SET name=?,prompt=?,auto_reply=?,delay=? WHERE id=?",
    [name,prompt,auto_reply,delay,id]
  )

  res.json({msg:"updated"})
})

// CHAT
app.post("/api/chat", async (req,res)=>{

  const { bot_id, message } = req.body

  const [bot] = await db.query("SELECT * FROM bots WHERE id=?", [bot_id])
  const b = bot[0]

  if(!b.auto_reply){
    return res.json({ reply:"Bot OFF" })
  }

  await new Promise(r=>setTimeout(r,b.delay*1000))

  let reply = "Halo kak 😊"

  if(message.includes("harga")){
    reply = "Harga cuma 199rb 🔥 Mau order?"
  }

  res.json({ reply })
})

// 💳 PAYMENT
app.post("/api/pay", async (req,res)=>{

  const order_id = "ORDER-"+Date.now()

  const trx = await snap.createTransaction({
    transaction_details:{
      order_id,
      gross_amount:99000
    }
  })

  await db.query(
    "INSERT INTO transactions (user_id,order_id,amount,status) VALUES (?,?,?,?)",
    [req.body.user_id,order_id,99000,"pending"]
  )

  res.json({ token: trx.token })
})

// CALLBACK
app.post("/api/payment-callback", async (req,res)=>{

  const { order_id, transaction_status } = req.body

  if(transaction_status === "settlement"){

    const [trx] = await db.query(
      "SELECT * FROM transactions WHERE order_id=?",
      [order_id]
    )

    const user_id = trx[0].user_id

    await db.query(
      "UPDATE users SET plan='PRO' WHERE id=?",
      [user_id]
    )
  }

  res.send("OK")
})

app.listen(3000)