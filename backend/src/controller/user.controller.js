import bcrypt ,{hash} from 'bcrypt';
import {User} from '../Models/userModel.js';
import {Meeting} from '../Models/meetingModel.js';
import httpStatus from 'http-status';
import crypto from 'crypto';




const login =async (req,res)=>{
    const {username,password}=req.body;

    if(!username || !password){
        return res.status(httpStatus.BAD_REQUEST).json({message:"Username and password are required"});
    }

    try{
        const user=await User.findOne({username});

        if(!user){
            return res.status(httpStatus.NOT_FOUND).json({message:"User not found"});
        }
        
        if(await bcrypt.compare(password,user.password)){
            let token = crypto.randomBytes(20).toString("hex");

            user.token=token;
            await user.save();
            return res.status(httpStatus.OK).json({token:token});
        }

        return res.status(httpStatus.UNAUTHORIZED).json({message:"Invalid username or password"});
    }
    catch(err){
        return res.status(500).json({message:`Something went wrong ${err}`});
    }
}


const register=async (req,res)=>{
    const {name,username,password} =req.body;

    if(!name || !username || !password){
        return res.status(httpStatus.BAD_REQUEST).json({message:"Name, username, and password are required"});
    }

    try{
        const existingUser=await User.findOne({username});

        if(existingUser){
            return res.status(httpStatus.FOUND).json({message : "User already register"});
        }

        const hashedPassword=await bcrypt.hash(password,10);

        const newUser = new User({
            name: name,
            username:username,
            password:hashedPassword
        });
        await newUser.save();

        res.status(httpStatus.CREATED).json({message: "User Registered"})

        
    }
    catch(e){
        res.status(httpStatus.INTERNAL_SERVER_ERROR).json({message:"Unable to register right now"});
    }
}
const getUserHistory = async (req, res) => {
    const { token } = req.query;

    try {
        const user = await User.findOne({ token: token });
        const meetings = await Meeting.find({ user_id: user.username })
        res.json(meetings)
    } catch (e) {
        res.json({ message: `Something went wrong ${e}` })
    }
}
const addToHistory = async (req, res) => {
    const { token, meeting_code } = req.body;

    try {
        const user = await User.findOne({ token: token });

        const newMeeting = new Meeting({
            user_id: user.username,
            meetingCode: meeting_code
        })

        await newMeeting.save();

        res.status(httpStatus.CREATED).json({ message: "Added code to history" })
    } catch (e) {
        res.json({ message: `Something went wrong ${e}` })
    }
}


export {login,register,getUserHistory,addToHistory };