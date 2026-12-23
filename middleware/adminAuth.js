export default function adminAuth(req,res,next){

if(!req.session.user){
return res.redirect("/");
}

if(req.session.user.role !== "admin" && req.session.user.role !== "superadmin"){
return res.redirect("/student");
}

next();

}
