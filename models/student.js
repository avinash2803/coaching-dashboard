import mongoose from "mongoose";

const StudentSchema = new mongoose.Schema({
  project: {
    type: String,
    enum: ["bhoramdev", "maniyari", "korba"],
    default: "bhoramdev",
    index: true
  },
  roll: Number,
  name: String,
  studentMobile: String,
  father: String,
  fatherMobile: String,
  email: String,
  dob: String,
  gender: String,
  category: String,
  course: String,
  admissionDate: String,
  aadhaar: String,
  rank: String,
  bloodGroup: String,
  area: String,
year: String, 
status: {
  type: String,
  enum: ["Active", "Dropout"],
  default: "Active"
},

dropoutDate: {
  type: String,
  default: ""
},

dropoutReason: {
  type: String,
  default: ""
},
achievements: {
  type: [{
    type: String,
    enum: ["Qualified", "Employed"]
  }],
  default: []
},

  photoId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "uploads.files" // GridFS reference
  },

  attendance: Object,
  classTests: {
  type: Object,
  default: {}
},

mockTests: {
  type: Object,
  default: {}
},
mainsTests: {
  type: Object,
  default: {}
},
  
remarks: String

});

export default mongoose.model("Student", StudentSchema);
