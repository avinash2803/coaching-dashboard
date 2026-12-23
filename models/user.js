import mongoose from "mongoose";

const UserSchema = new mongoose.Schema({

username: String,

password: String,

role: {
type: String,
enum: ["superadmin", "admin","student"]
},
  project: {
    type: String,
    enum: ["bhoramdev", "maniyari", "korba", "all"],
    default: "bhoramdev"
  },
studentId: {
type: mongoose.Schema.Types.ObjectId,
ref: "Student"
}

});

export default mongoose.model("User", UserSchema);
